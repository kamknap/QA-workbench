/**
 * Prototype (Stage 0) mock API for the parts that have no backend yet:
 * - `polishBugReport` and `testConnection` until the llm Edge Function lands (Stage 1, PR 2);
 * - test cases and requirement links until Stage 2. Their screens are disabled in the
 *   navigation, so this data never mixes with real Supabase data.
 * Data lives in memory and resets on reload.
 */
import { z } from "zod"
import { mockPolishedDraft, mockPolishedDraftPl } from "@/mocks/bug-reports"
import { mockLinks } from "@/mocks/requirements"
import { mockGeneratedScenarios, mockTestCases } from "@/mocks/test-cases"
import {
  bugReportDraftSchema,
  testCaseSchema,
  type BugReportDraft,
  type RequirementTestLink,
  type TestCase,
} from "@/lib/schemas"

const LATENCY_MS = 250
const GENERATE_MS = 1800

function delay<T>(value: T, ms = LATENCY_MS, signal?: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => resolve(structuredClone(value)), ms)
    signal?.addEventListener("abort", () => {
      clearTimeout(t)
      reject(new DOMException("Cancelled", "AbortError"))
    })
  })
}

const db = {
  testCases: z.array(testCaseSchema).parse(mockTestCases),
  links: [...mockLinks] as RequirementTestLink[],
}

export class MockLlmError extends Error {
  constructor(public code: "invalid_model_output" | "rate_limited") {
    super(
      code === "invalid_model_output"
        ? "The output did not match the expected format, also after one automatic retry."
        : "Gemini rate limit reached. Try again in about a minute.",
    )
  }
}

let seq = 100
const newId = (prefix: string) => `${prefix}-${++seq}`

export const api = {
  /** Mock of the `bug_report.polish` LLM task. */
  polishBugReport: async (
    rawNotes: string,
    outputLanguage: "en" | "pl",
    signal?: AbortSignal,
  ): Promise<BugReportDraft> => {
    const fixture = outputLanguage === "pl" ? mockPolishedDraftPl : mockPolishedDraft
    const out = await delay(fixture, GENERATE_MS, signal)
    // Prototype hook to show the error path: notes containing "#fail" simulate invalid output.
    if (rawNotes.includes("#fail")) throw new MockLlmError("invalid_model_output")
    return bugReportDraftSchema.parse(out)
  },
  listTestCases: (projectId: string) =>
    delay(db.testCases.filter((t) => t.projectId === projectId)),
  /** Mock of the `scenarios.generate` LLM task. */
  generateScenarios: (_input: string, signal?: AbortSignal): Promise<TestCase[]> =>
    delay(z.array(testCaseSchema).parse(mockGeneratedScenarios), GENERATE_MS, signal),
  saveTestCases: (cases: TestCase[]) => {
    for (const c of cases) {
      const saved = testCaseSchema.parse({ ...c, id: newId("tc") })
      db.testCases.push(saved)
    }
    return delay(cases.length)
  },
  updateTestCase: (tc: TestCase, requirementIds: string[]) => {
    const saved = testCaseSchema.parse(tc)
    const i = db.testCases.findIndex((x) => x.id === tc.id)
    if (i >= 0) db.testCases[i] = saved
    db.links = [
      ...db.links.filter((l) => l.testCaseId !== tc.id),
      ...requirementIds.map((requirementId) => ({ requirementId, testCaseId: tc.id })),
    ]
    return delay(saved)
  },
  setTestCaseStatus: (ids: string[], status: TestCase["status"]) => {
    for (const tc of db.testCases) if (ids.includes(tc.id)) tc.status = status
    return delay(ids.length)
  },
  deleteTestCases: (ids: string[]) => {
    db.testCases = db.testCases.filter((t) => !ids.includes(t.id))
    db.links = db.links.filter((l) => !ids.includes(l.testCaseId))
    return delay(ids.length)
  },
  listLinks: () => delay(db.links),
  setLinks: (links: RequirementTestLink[]) => {
    db.links = links
    return delay(links)
  },

  testConnection: () => delay({ ok: true, model: "mock", latencyMs: 412 }, 900),
}
