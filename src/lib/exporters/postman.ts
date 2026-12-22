import type { ApiAssertion, ApiTestCase } from "@shared/tasks.ts"
import { concretePath, placeholdersIn } from "@/lib/api-spec"

/** The schema URL Postman's own SDK (postman-collection) writes for v2.1 collections. */
export const POSTMAN_SCHEMA = "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"

export interface ApiSuiteExport {
  name: string
  baseUrl: string
  testCases: ApiTestCase[]
}

const js = (v: string) => JSON.stringify(v)

const GET_PATH =
  'const at = (o, p) => p === "" ? o : p.split(".").reduce((v, k) => (v === null || v === undefined ? undefined : v[k]), o);'
const TYPE_OF = 'const typeOf = (v) => v === null ? "null" : Array.isArray(v) ? "array" : typeof v;'

function assertionLine(a: ApiAssertion): string {
  const target = a.path || "body"
  const value = `at(pm.response.json(), ${js(a.path)})`
  const body =
    a.check === "exists"
      ? `pm.expect(${value}).to.not.equal(undefined);`
      : a.check === "equals"
        ? `pm.expect(${value}).to.eql(${a.expected});`
        : `pm.expect(typeOf(${value})).to.equal(${js(a.expected)});`
  const name =
    a.check === "exists"
      ? `${target} exists`
      : a.check === "equals"
        ? `${target} equals ${a.expected}`
        : `${target} is ${a.expected}`
  return `pm.test(${js(name)}, function () { ${body} });`
}

function testScript(c: ApiTestCase): string[] {
  return [
    `pm.test(${js(`Status is ${c.expectedStatus}`)}, function () { pm.response.to.have.status(${c.expectedStatus}); });`,
    ...(c.assertions.length > 0 ? [GET_PATH, TYPE_OF, ...c.assertions.map(assertionLine)] : []),
  ]
}

function request(c: ApiTestCase) {
  const path = concretePath(c).replace(/^\/+/, "")
  const query = c.query.map((q) => ({ key: q.name, value: q.value }))
  const qs = c.query.map((q) => `${q.name}=${q.value}`).join("&")
  return {
    method: c.method,
    header: c.headers.map((h) => ({ key: h.name, value: h.value })),
    url: {
      raw: `{{baseUrl}}/${path}${qs ? `?${qs}` : ""}`,
      host: ["{{baseUrl}}"],
      path: path === "" ? [] : path.split("/"),
      ...(query.length > 0 ? { query } : {}),
    },
    ...(c.body.trim() !== ""
      ? { body: { mode: "raw", raw: c.body, options: { raw: { language: "json" } } } }
      : {}),
  }
}

/**
 * A Postman Collection v2.1 (SPEC 5.8): one folder per operation, one request per
 * test case with its status and assertion checks, `{{baseUrl}}` and every secret
 * placeholder as collection variables.
 */
export function toPostmanCollection(suite: ApiSuiteExport, id = crypto.randomUUID()) {
  const groups = new Map<string, ApiTestCase[]>()
  for (const c of suite.testCases) {
    const key = `${c.method} ${c.path}`
    groups.set(key, [...(groups.get(key) ?? []), c])
  }
  const variables = placeholdersIn(
    suite.testCases.flatMap((c) => [
      concretePath(c),
      c.body,
      ...c.headers.map((h) => h.value),
      ...c.query.map((q) => q.value),
    ]),
  ).filter((v) => v !== "baseUrl")
  return {
    info: { _postman_id: id, name: suite.name, schema: POSTMAN_SCHEMA },
    item: [...groups].map(([name, cases]) => ({
      name,
      item: cases.map((c) => ({
        name: `[${c.category}] ${c.title}`,
        request: request(c),
        event: [{ listen: "test", script: { type: "text/javascript", exec: testScript(c) } }],
      })),
    })),
    variable: [
      { key: "baseUrl", value: suite.baseUrl, type: "string" },
      ...variables.map((key) => ({ key, value: "", type: "string" })),
    ],
  }
}
