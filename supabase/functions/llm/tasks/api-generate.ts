import { JSON_PATH_RE, JSON_TYPES } from "../../_shared/tasks.ts"
import type { ApiTestCase } from "../../_shared/tasks.ts"
import { commonRules, inputBlock, projectContextBlock } from "../prompt.ts"
import type { TaskDefinition } from "./types.ts"

const HEADER_NAME_RE = /^[A-Za-z0-9!#$%&'*+.^_`|~-]+$/

const isJson = (s: string) => {
  try {
    JSON.parse(s)
    return true
  } catch {
    return false
  }
}

/** What is wrong with one test case, or null; code checks what the schema cannot. */
export function apiCaseProblem(c: ApiTestCase, operations: Set<string>): string | null {
  const op = `${c.method} ${c.path}`
  if (!operations.has(op)) return `operation not in the input: ${op.slice(0, 120)}`
  if (c.body.trim() !== "" && !isJson(c.body)) return `body is not valid JSON in "${c.title}"`
  const badHeader = c.headers.find((h) => !HEADER_NAME_RE.test(h.name))
  if (badHeader) return `invalid header name: ${badHeader.name.slice(0, 60)}`
  for (const a of c.assertions) {
    if (!JSON_PATH_RE.test(a.path)) return `invalid assertion path: ${a.path.slice(0, 60)}`
    if (a.check === "equals" && !isJson(a.expected)) {
      return `equals expects a JSON literal: ${a.expected.slice(0, 60)}`
    }
    if (a.check === "type" && !(JSON_TYPES as readonly string[]).includes(a.expected)) {
      return `unknown JSON type: ${a.expected.slice(0, 40)}`
    }
  }
  return null
}

/**
 * api.generate (SPEC 5.8): API test cases for operations the user picked. The
 * operations, their details and boundary values come from code (OpenAPI or curl
 * parsed in the browser, secrets already replaced with {{placeholders}}).
 */
export const apiGenerate: TaskDefinition<"api.generate"> = {
  name: "api.generate",
  build: ({ input, project, outputLanguage }) => ({
    system: [
      "You are a senior QA engineer designing API tests for the operations in the input.",
      "For each operation write test cases in these categories, as they apply:",
      "- positive: a valid request and the documented success status.",
      "- validation: missing required fields, wrong types, invalid formats; expect 400 or 422 as documented.",
      "- auth: missing or invalid credentials (401) and insufficient rights (403), only when the operation needs auth.",
      "- boundary: the boundary values listed in the operation details; values just outside are invalid.",
      "- not_found: a path parameter that does not exist (404), only for operations with path parameters.",
      "- other: anything else worth testing, such as idempotency or methods not allowed.",
      "Rules for the fields:",
      "- method and path: copy them exactly from an operation in the input; keep {templates} in path and give their values in pathParams.",
      "- headers: only those the request needs (Content-Type for a body, auth). Use placeholders for secrets: Authorization: Bearer {{token}}, X-API-Key: {{apiKey}}. Keep {{placeholders}} from the input as they are.",
      "- body: a JSON document as text, or an empty string when the request has none.",
      "- expectedStatus: prefer the statuses the operation documents.",
      '- assertions: 0 to 5 checks on the JSON response. path is a dot path (user.email, items.0.id; empty for the whole body); check is exists (expected empty), equals (expected is a JSON literal such as "abc", 5 or true) or type (expected is string, number, boolean, object, array or null). Assert only what the operation documents.',
      "- Synthetic data only: example.com emails, made-up names and ids.",
      "- notes: up to 5 short remarks, such as gaps in the documentation.",
      `Write at most ${Math.min(60, input.operations.length * 8)} test cases in total.`,
      commonRules(outputLanguage),
      "Exception: method, path, header names, JSON bodies and assertion paths stay exactly as the API defines them.",
    ].join("\n"),
    parts: [
      { text: `Project context:\n${projectContextBlock(project!)}` },
      {
        text: [
          input.baseUrl && `Base URL: ${input.baseUrl}`,
          `Source: ${input.sourceKind === "openapi" ? "OpenAPI document" : "curl commands"}`,
          input.focus && inputBlock("focus", input.focus),
          ...input.operations.map((o, i) =>
            inputBlock(
              `operation_${i + 1}`,
              [`${o.method} ${o.path}`, o.summary && `Summary: ${o.summary}`, o.details]
                .filter(Boolean)
                .join("\n"),
            )
          ),
        ]
          .filter(Boolean)
          .join("\n\n"),
      },
    ],
    imagePaths: [],
  }),
  check: ({ input }, output) => {
    const operations = new Set(input.operations.map((o) => `${o.method} ${o.path}`))
    for (const c of output.testCases) {
      const problem = apiCaseProblem(c, operations)
      if (problem) return { ok: false, error: problem }
    }
    const testCases = output.testCases.map((c) => ({
      ...c,
      assertions: c.assertions.map((a) => (a.check === "exists" ? { ...a, expected: "" } : a)),
    }))
    return { ok: true, output: { ...output, testCases } }
  },
}
