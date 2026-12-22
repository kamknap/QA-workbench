import { describe, expect, it } from "vitest"
import {
  boundsOf,
  concretePath,
  maskBody,
  maskHeader,
  maskQuery,
  parseCurl,
  parseOpenApi,
  placeholdersIn,
  tokenize,
} from "@/lib/api-spec"

const SPEC_YAML = `
openapi: 3.0.3
info: { title: Shop API, version: "1" }
servers:
  - url: https://{env}.example.com/v1/
    variables: { env: { default: api } }
security: [{ bearer: [] }]
components:
  securitySchemes:
    bearer: { type: http, scheme: bearer }
  schemas:
    Item:
      type: object
      required: [name, qty]
      properties:
        name: { type: string, minLength: 1, maxLength: 50 }
        qty: { type: integer, minimum: 1, maximum: 99 }
        tags: { type: array, items: { type: string }, maxItems: 5 }
        parent: { $ref: "#/components/schemas/Item" }
paths:
  /items/{id}:
    parameters:
      - { name: id, in: path, required: true, schema: { type: integer, minimum: 1 } }
    get:
      summary: Get an item
      responses:
        "200":
          description: The item
          content: { application/json: { schema: { $ref: "#/components/schemas/Item" } } }
        "404": { description: Not found }
    delete:
      security: []
      responses: { "204": { description: Deleted } }
  /items:
    post:
      operationId: createItem
      parameters:
        - { name: dryRun, in: query, schema: { type: boolean } }
      requestBody:
        required: true
        content: { application/json: { schema: { $ref: "#/components/schemas/Item" } } }
      responses: { "201": { description: Created }, "400": { description: Invalid }, default: { description: Error } }
`

describe("parseOpenApi", () => {
  it("lists operations with details, statuses and security", () => {
    const r = parseOpenApi(SPEC_YAML)
    if (!r.ok) throw new Error(r.error)
    expect(r.title).toBe("Shop API")
    expect(r.baseUrl).toBe("https://api.example.com/v1")
    expect(r.operations.map((o) => o.id)).toEqual([
      "GET /items/{id}",
      "DELETE /items/{id}",
      "POST /items",
    ])
    const [get, del, post] = r.operations
    expect(get!.statuses).toEqual([200, 404])
    expect(get!.secured).toBe(true)
    expect(del!.secured).toBe(false)
    expect(get!.details).toContain("Path parameters: id (integer, required, range 1..)")
    expect(get!.details).toContain("Response 200 fields: name (string, required, length 1..50)")
    expect(get!.details).toContain("Security: bearer (http bearer)")
    expect(post!.summary).toBe("createItem")
    expect(post!.statuses).toEqual([201, 400])
    expect(post!.details).toContain("Body (application/json, required):")
    expect(post!.details).toContain("- qty (integer, required, range 1..99)")
    expect(post!.details).toContain("- parent (object, recursive)")
    expect(post!.details).toContain("- name length: 0, 1, 50, 51")
    expect(post!.details).toContain("- qty: 0, 1, 99, 100")
    expect(post!.details).toContain("- tags items: 5, 6")
  })

  it("reads JSON and 3.1 exclusive limits", () => {
    const r = parseOpenApi(
      JSON.stringify({
        openapi: "3.1.0",
        paths: {
          "/p": {
            get: {
              parameters: [
                {
                  name: "n",
                  in: "query",
                  schema: { type: "number", exclusiveMinimum: 0, maximum: 10 },
                },
              ],
              responses: { 200: { description: "ok" } },
            },
          },
        },
      }),
    )
    if (!r.ok) throw new Error(r.error)
    expect(r.baseUrl).toBe("")
    expect(r.operations[0]!.details).toContain("- n: 0, 0.01, 10, 10.01")
  })

  it("refuses what it cannot read", () => {
    expect(parseOpenApi("  ")).toEqual({ ok: false, error: "empty" })
    expect(parseOpenApi("a: [").ok).toBe(false)
    expect(parseOpenApi('{"swagger": "2.0", "paths": {}}')).toEqual({
      ok: false,
      error: "swagger2",
    })
    expect(parseOpenApi("title: not a spec")).toEqual({ ok: false, error: "notOpenApi" })
    expect(parseOpenApi('{"openapi": "3.0.0", "paths": {}}')).toEqual({
      ok: false,
      error: "noOperations",
    })
  })
})

describe("boundsOf", () => {
  it("computes two-value boundaries for one or two limits", () => {
    expect(boundsOf(1, 10, 1)).toEqual([0, 1, 10, 11])
    expect(boundsOf(undefined, 5, 1)).toEqual([5, 6])
    expect(boundsOf(0.5, undefined, 0.01)).toEqual([0.49, 0.5])
  })
})

describe("tokenize", () => {
  it("handles quotes, escapes, $'' and line continuations", () => {
    const t = tokenize(`curl -H 'A: b c' \\\n  -d "{\\"x\\": 1}" $'a\\nb'`)
    expect(t).toEqual(["curl", "-H", "A: b c", "-d", '{"x": 1}', "a\nb"])
  })
})

describe("parseCurl", () => {
  it("reads requests, masks secrets and keeps a safe copy of the text", () => {
    const text = [
      `curl -X POST 'https://api.example.com/v1/login?api_key=k-12345' \\`,
      `  -H 'Authorization: Bearer abc.def.ghi' -H 'Content-Type: application/json' \\`,
      `  --data-raw '{"email":"a@example.com","password":"hunter22"}'`,
      `curl https://api.example.com/v1/items/7 -b 'sid=s3cr3t'`,
      `curl https://api.example.com/v1/items/8`,
    ].join("\n")
    const r = parseCurl(text)
    if (!r.ok) throw new Error(r.error)
    expect(r.baseUrl).toBe("https://api.example.com")
    expect(r.operations.map((o) => o.id)).toEqual([
      "POST /v1/login",
      "GET /v1/items/7",
      "GET /v1/items/8",
    ])
    expect(r.masked).toBe(4)
    const login = r.operations[0]!
    expect(login.secured).toBe(true)
    expect(login.details).toContain("Query: api_key={{apiKey}}")
    expect(login.details).toContain("Authorization: Bearer {{token}}")
    expect(login.details).toContain('"password": "{{password}}"')
    expect(login.details).toContain("Body fields: email (string); password (string)")
    expect(r.operations[1]!.details).toContain("Cookie: {{cookie}}")
    for (const secret of ["abc.def.ghi", "k-12345", "hunter22", "sid=s3cr3t"]) {
      expect(login.details + r.operations[1]!.details).not.toContain(secret)
      expect(r.safeText).not.toContain(secret)
    }
  })

  it("supports -G, -u, -I, --json and user info in the URL", () => {
    const r = parseCurl(
      [
        `curl -G https://x.test/search -d q=shoes`,
        `curl -u me:pw https://x.test/me`,
        `curl -I https://x.test/health`,
        `curl --json '{"a":1}' https://user:pass@x.test/things`,
      ].join("\n"),
    )
    if (!r.ok) throw new Error(r.error)
    expect(r.operations.map((o) => o.id)).toEqual([
      "GET /search",
      "GET /me",
      "HEAD /health",
      "POST /things",
    ])
    expect(r.operations[0]!.details).toContain("Query: q=shoes")
    expect(r.operations[1]!.details).toContain("Authorization: Basic {{basicAuth}}")
    expect(r.operations[3]!.details).toContain("Authorization: Basic {{basicAuth}}")
    expect(r.safeText).not.toContain("me:pw")
  })

  it("refuses text without a usable command", () => {
    expect(parseCurl("")).toEqual({ ok: false, error: "empty" })
    expect(parseCurl("wget https://x.test")).toEqual({ ok: false, error: "noOperations" })
    expect(parseCurl("curl -s")).toEqual({ ok: false, error: "invalid" })
  })
})

describe("secrets", () => {
  it("masks auth headers, keeps placeholders and plain headers", () => {
    expect(maskHeader("authorization", "Basic dXNlcjpwYXNz")).toBe("Basic {{basicAuth}}")
    expect(maskHeader("Authorization", "xyz")).toBe("{{authorization}}")
    expect(maskHeader("X-API-Key", "k")).toBe("{{apiKey}}")
    expect(maskHeader("X-Auth-Token", "t")).toBe("{{token}}")
    expect(maskHeader("Authorization", "Bearer {{token}}")).toBeNull()
    expect(maskHeader("Accept", "application/json")).toBeNull()
    expect(maskQuery("access_token", "t")).toBe("{{token}}")
    expect(maskQuery("page", "2")).toBeNull()
  })

  it("masks secret fields in JSON and form bodies", () => {
    expect(maskBody('{"user":{"client_secret":"x","name":"a"}}')).toEqual({
      body: '{\n  "user": {\n    "clientSecret": "{{clientSecret}}",\n    "name": "a"\n  }\n}'.replace(
        '"clientSecret": "{{clientSecret}}"',
        '"client_secret": "{{clientSecret}}"',
      ),
      masked: 1,
    })
    expect(maskBody("user=a&password=b")).toEqual({
      body: "user=a&password={{password}}",
      masked: 1,
    })
    expect(maskBody('{"name":"a"}')).toEqual({ body: '{"name":"a"}', masked: 0 })
  })

  it("lists placeholders and fills path parameters", () => {
    expect(placeholdersIn(["{{a}} {{b}}", "{{a}}"])).toEqual(["a", "b"])
    expect(
      concretePath({
        path: "/u/{id}/{name}/{x}",
        pathParams: [
          { name: "id", value: "a b" },
          { name: "name", value: "{{user}}" },
        ],
      }),
    ).toBe("/u/a%20b/{{user}}/{{x}}")
  })
})
