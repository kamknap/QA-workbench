import { Collection, type Item } from "postman-collection"
import type { ApiTestCase } from "@shared/tasks.ts"
import { describe, expect, it } from "vitest"
import { apiCasesToTestCases, apiSuiteToMarkdown, undocumentedStatus } from "@/lib/api-tests"
import { POSTMAN_SCHEMA, toPostmanCollection } from "./postman"
import { envName, toPytestRequests } from "./pytest-requests"

const get: ApiTestCase = {
  title: "Zwraca produkt",
  method: "GET",
  path: "/items/{id}",
  category: "positive",
  pathParams: [{ name: "id", value: "7" }],
  query: [{ name: "fields", value: "name,qty" }],
  headers: [{ name: "Authorization", value: "Bearer {{token}}" }],
  body: "",
  expectedStatus: 200,
  assertions: [
    { path: "name", check: "equals", expected: '"Mug \\"XL\\""' },
    { path: "tags", check: "type", expected: "array" },
    { path: "", check: "exists", expected: "" },
  ],
}
const post: ApiTestCase = {
  title: 'Too long name """ is rejected',
  method: "POST",
  path: "/items",
  category: "boundary",
  pathParams: [],
  query: [],
  headers: [
    { name: "Content-Type", value: "application/json" },
    { name: "X-API-Key", value: "{{apiKey}}" },
  ],
  body: '{"name": "' + "a".repeat(51) + '", "qty": 1}',
  expectedStatus: 400,
  assertions: [],
}
const suite = { name: "Shop API", baseUrl: "https://api.example.com/v1", testCases: [get, post] }

describe("toPostmanCollection", () => {
  const json = toPostmanCollection(suite, "00000000-0000-4000-8000-000000000000")

  it("writes v2.1 with folders per operation, variables and test scripts", () => {
    expect(json.info).toEqual({
      _postman_id: "00000000-0000-4000-8000-000000000000",
      name: "Shop API",
      schema: POSTMAN_SCHEMA,
    })
    expect(json.item.map((g) => g.name)).toEqual(["GET /items/{id}", "POST /items"])
    expect(json.variable.map((v) => v.key)).toEqual(["baseUrl", "token", "apiKey"])
    const req = json.item[0]!.item[0]!.request
    expect(req.url.raw).toBe("{{baseUrl}}/items/7?fields=name,qty")
    expect(req.url.path).toEqual(["items", "7"])
    const exec = json.item[0]!.item[0]!.event[0]!.script.exec
    expect(exec[0]).toContain("pm.response.to.have.status(200)")
    expect(exec.join("\n")).toContain('to.eql("Mug \\"XL\\"")')
  })

  it("loads in Postman's official SDK and round-trips", () => {
    // The SDK's typings lag its runtime (string methods, raw body options).
    const collection = new Collection(json as never)
    const out = collection.toJSON() as typeof json
    expect(out.info.schema).toBe(POSTMAN_SCHEMA)
    const requests: { method: string; url: string; body?: string }[] = []
    const sdk = collection as unknown as { forEachItem: (cb: (item: Item) => void) => void }
    sdk.forEachItem((item) =>
      requests.push({
        method: item.request.method,
        url: item.request.url.toString(),
        body: item.request.body?.raw,
      }),
    )
    expect(requests).toEqual([
      { method: "GET", url: "{{baseUrl}}/items/7?fields=name,qty", body: undefined },
      { method: "POST", url: "{{baseUrl}}/items", body: post.body },
    ])
    expect(collection.variables.get("baseUrl")).toBe("https://api.example.com/v1")
    // Every test script is valid JavaScript.
    for (const g of json.item) {
      for (const i of g.item)
        expect(() => new Function(i.event[0]!.script.exec.join("\n"))).not.toThrow()
    }
  })
})

describe("toPytestRequests", () => {
  const py = toPytestRequests(suite)

  it("writes one test per case with status and assertion checks", () => {
    expect(py).toContain('BASE_URL = os.environ.get("BASE_URL", "https://api.example.com/v1")')
    expect(py).toContain("def test_001_zwraca_produkt():")
    expect(py).toContain(
      [
        "    response = send(",
        '        "GET",',
        '        "/items/7",',
        '        query=[("fields", "name,qty")],',
        '        headers={"Authorization": "Bearer {{token}}"},',
        "    )",
      ].join("\n"),
    )
    expect(py).toContain('assert at(data, "name") == json.loads("\\"Mug \\\\\\"XL\\\\\\"\\"")')
    expect(py).toContain('assert type_of(at(data, "tags")) == "array"')
    expect(py).toContain('assert at(data, "") is not MISSING')
    expect(py).toContain("def test_002_too_long_name_is_rejected():")
    expect(py).toContain('"""boundary: Too long name \\"\\"\\" is rejected"""')
    expect(py).toContain("# POST /items")
  })

  it("names environment variables for placeholders", () => {
    expect(envName("token")).toBe("TOKEN")
    expect(envName("apiKey")).toBe("API_KEY")
    expect(envName("basicAuth")).toBe("BASIC_AUTH")
  })
})

describe("api test helpers", () => {
  it("writes Markdown per operation", () => {
    const md = apiSuiteToMarkdown({ ...suite, notes: ["No error bodies."] }, "pl")
    expect(md).toContain("## `GET /items/{id}`")
    expect(md).toContain("### [positive] Zwraca produkt")
    expect(md).toContain("- `GET /items/7`")
    expect(md).toContain("- Nagłówki: Authorization: Bearer {{token}}")
    expect(md).toContain("- Oczekiwane: Status 200")
    expect(md).toContain('  - name = "Mug \\"XL\\""')
    expect(md).toContain("## Uwagi")
  })

  it("turns cases into library test cases tagged api", () => {
    const [a, b] = apiCasesToTestCases([get, post], suite.baseUrl, "en")
    expect(a).toMatchObject({
      title: "Zwraca produkt",
      preconditions: "Base URL: https://api.example.com/v1",
      type: "positive",
      priority: "high",
      tags: ["api", "positive"],
      status: "draft",
      generated: true,
      requirementIds: [],
    })
    expect(a!.steps[0]).toEqual({
      action: "Send GET /items/7",
      data: "Query: fields=name,qty\nHeaders: Authorization: Bearer {{token}}",
      expected: 'Status 200\nname = "Mug \\"XL\\""\ntags is array\nbody exists',
    })
    expect(b).toMatchObject({ type: "boundary", technique: "boundary_value_analysis" })
  })

  it("flags statuses the documentation does not list", () => {
    expect(undocumentedStatus(get, [200, 404])).toBe(false)
    expect(undocumentedStatus(post, [201])).toBe(true)
    expect(undocumentedStatus(post, [])).toBe(false)
    expect(undocumentedStatus(post, undefined)).toBe(false)
  })
})
