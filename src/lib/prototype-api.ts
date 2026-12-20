/**
 * Prototype (Stage 0) mock API for test cases and requirement links, kept until
 * Stage 2 creates their tables. Their screens are disabled in the navigation, so
 * this data never mixes with real Supabase data.
 * Data lives in memory and resets on reload.
 */
import { z } from "zod"
import { mockLinks } from "@/mocks/requirements"
import { mockGeneratedScenarios, mockTestCases } from "@/mocks/test-cases"
import { testCaseSchema, type RequirementTestLink, type TestCase } from "@/lib/schemas"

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

let seq = 100
const newId = (prefix: string) => `${prefix}-${++seq}`

export const api = {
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
}
