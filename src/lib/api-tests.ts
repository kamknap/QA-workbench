import type { ApiAssertion, ApiCategory, ApiTestCase } from "@shared/tasks.ts"
import type { Lang } from "@/i18n/core"
import type { NewTestCase } from "@/lib/api"
import { concretePath } from "@/lib/api-spec"
import type { ApiSuiteExport } from "@/lib/exporters/postman"
import type { Priority, Technique, TestType } from "@/lib/schemas"

const L = {
  en: {
    baseUrl: "Base URL",
    send: "Send",
    query: "Query",
    headers: "Headers",
    body: "Body",
    status: "Status",
    expected: "Expected",
    notes: "Notes",
    cases: "test cases",
  },
  pl: {
    baseUrl: "Bazowy URL",
    send: "Wyślij",
    query: "Query",
    headers: "Nagłówki",
    body: "Body",
    status: "Status",
    expected: "Oczekiwane",
    notes: "Uwagi",
    cases: "przypadków testowych",
  },
} as const

/** "user.email exists", "name = "A"", "items is array". */
export function assertionText(a: ApiAssertion): string {
  const target = a.path || "body"
  if (a.check === "exists") return `${target} exists`
  if (a.check === "equals") return `${target} = ${a.expected}`
  return `${target} is ${a.expected}`
}

/** The request as plain lines: query, headers and body. */
export function requestLines(c: ApiTestCase, lang: Lang): string[] {
  const l = L[lang]
  return [
    ...(c.query.length > 0
      ? [`${l.query}: ${c.query.map((q) => `${q.name}=${q.value}`).join("&")}`]
      : []),
    ...(c.headers.length > 0
      ? [`${l.headers}: ${c.headers.map((h) => `${h.name}: ${h.value}`).join("; ")}`]
      : []),
    ...(c.body.trim() !== "" ? [`${l.body}: ${c.body}`] : []),
  ]
}

/** Markdown for the suite: one section per operation. */
export function apiSuiteToMarkdown(
  suite: ApiSuiteExport & { notes?: string[] },
  lang: Lang = "en",
): string {
  const l = L[lang]
  const out = [`# ${suite.name}`, ""]
  if (suite.baseUrl) out.push(`${l.baseUrl}: \`${suite.baseUrl}\``, "")
  let last = ""
  for (const c of suite.testCases) {
    const op = `${c.method} ${c.path}`
    if (op !== last) out.push(`## \`${op}\``, "")
    last = op
    out.push(`### [${c.category}] ${c.title}`, "")
    out.push(`- \`${c.method} ${concretePath(c)}\``)
    for (const line of requestLines(c, lang)) out.push(`- ${line.replace(/\n/g, " ")}`)
    out.push(`- ${l.expected}: ${l.status} ${c.expectedStatus}`)
    for (const a of c.assertions) out.push(`  - ${assertionText(a)}`)
    out.push("")
  }
  if (suite.notes && suite.notes.length > 0) {
    out.push(`## ${l.notes}`, "", ...suite.notes.map((n) => `- ${n}`), "")
  }
  return out.join("\n")
}

const TYPE: Record<ApiCategory, TestType> = {
  positive: "positive",
  validation: "negative",
  auth: "negative",
  boundary: "boundary",
  not_found: "negative",
  other: "positive",
}
const TECHNIQUE: Record<ApiCategory, Technique> = {
  positive: "equivalence_partitioning",
  validation: "equivalence_partitioning",
  auth: "error_guessing",
  boundary: "boundary_value_analysis",
  not_found: "error_guessing",
  other: "other",
}
const PRIORITY: Record<ApiCategory, Priority> = {
  positive: "high",
  validation: "medium",
  auth: "high",
  boundary: "medium",
  not_found: "low",
  other: "low",
}

/** Test cases for the library (owner's choice in the Stage 5 plan), tagged `api`. */
export function apiCasesToTestCases(
  cases: ApiTestCase[],
  baseUrl: string,
  lang: Lang = "en",
): NewTestCase[] {
  const l = L[lang]
  return cases.map((c) => ({
    title: c.title,
    preconditions: baseUrl ? `${l.baseUrl}: ${baseUrl}` : "",
    steps: [
      {
        action: `${l.send} ${c.method} ${concretePath(c)}`,
        data: requestLines(c, lang).join("\n"),
        expected: [`${l.status} ${c.expectedStatus}`, ...c.assertions.map(assertionText)].join(
          "\n",
        ),
      },
    ],
    type: TYPE[c.category],
    technique: TECHNIQUE[c.category],
    priority: PRIORITY[c.category],
    tags: ["api", c.category.replace("_", "-")],
    status: "draft",
    generated: true,
    rationale: `${c.method} ${c.path}`,
    requirementIds: [],
  }))
}

/** Statuses an operation does not document; null when it documents none. */
export function undocumentedStatus(c: ApiTestCase, statuses: number[] | undefined): boolean {
  return !!statuses && statuses.length > 0 && !statuses.includes(c.expectedStatus)
}
