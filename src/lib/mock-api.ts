/**
 * Stage 0 mock API. Same shape the Supabase-backed API will have in Stage 1:
 * async functions returning validated domain objects. Data lives in memory and
 * resets on reload.
 */
import { z } from "zod"
import { mockBugReports, mockPolishedDraft, mockPolishedDraftPl } from "@/mocks/bug-reports"
import { mockAssets, mockProjects } from "@/mocks/projects"
import { mockLinks, mockRequirements } from "@/mocks/requirements"
import { mockGeneratedScenarios, mockTestCases } from "@/mocks/test-cases"
import { mockLimits, mockUsageToday } from "@/mocks/usage"
import {
  bugReportDraftSchema,
  bugReportSchema,
  projectSchema,
  requirementSchema,
  testCaseSchema,
  type BugReport,
  type BugReportDraft,
  type Project,
  type Requirement,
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
  projects: z.array(projectSchema).parse(mockProjects),
  assets: [...mockAssets],
  bugReports: z.array(bugReportSchema).parse(mockBugReports),
  requirements: [...mockRequirements],
  testCases: z.array(testCaseSchema).parse(mockTestCases),
  links: [...mockLinks] as RequirementTestLink[],
}

/** A requirement key that another requirement of the project already uses. */
export class KeyTakenError extends Error {
  constructor(public key: string) {
    super(`Key ${key} is already used in this project.`)
  }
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
  listProjects: () => delay(db.projects),
  getProject: (id: string) => delay(db.projects.find((p) => p.id === id) ?? null),
  saveProject: (p: Project) => {
    const parsed = projectSchema.parse({ ...p, updatedAt: new Date().toISOString() })
    const i = db.projects.findIndex((x) => x.id === p.id)
    if (i >= 0) db.projects[i] = parsed
    else db.projects.push(parsed)
    return delay(parsed)
  },
  createProject: (name: string) => {
    const p: Project = {
      id: newId("p"),
      name,
      description: "",
      platform: "web",
      glossary: [],
      roles: [],
      environments: [],
      devices: [],
      isConfidential: false,
      updatedAt: new Date().toISOString(),
    }
    db.projects.push(p)
    return delay(p)
  },
  deleteProject: (id: string) => {
    db.projects = db.projects.filter((p) => p.id !== id)
    return delay(true)
  },
  listAssets: (projectId: string) => delay(db.assets.filter((a) => a.projectId === projectId)),
  updateAssetCaption: (id: string, caption: string) => {
    const a = db.assets.find((x) => x.id === id)
    if (a) a.caption = caption
    return delay(true)
  },
  deleteAsset: (id: string) => {
    db.assets = db.assets.filter((a) => a.id !== id)
    return delay(true)
  },

  listBugReports: (projectId: string) =>
    delay(db.bugReports.filter((b) => b.projectId === projectId)),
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
  saveBugReport: (projectId: string, rawNotes: string, draft: BugReportDraft) => {
    const report: BugReport = bugReportSchema.parse({
      ...draft,
      id: newId("br"),
      projectId,
      rawNotes,
      createdAt: new Date().toISOString(),
    })
    db.bugReports.unshift(report)
    return delay(report)
  },
  deleteBugReport: (id: string) => {
    db.bugReports = db.bugReports.filter((b) => b.id !== id)
    return delay(true)
  },

  listRequirements: (projectId: string) =>
    delay(db.requirements.filter((r) => r.projectId === projectId)),
  /** Create (no id) or update a requirement. Keys must be unique within a project. */
  saveRequirement: (r: Omit<Requirement, "id"> & { id?: string }) => {
    const clash = db.requirements.some(
      (x) =>
        x.projectId === r.projectId && x.key.toLowerCase() === r.key.toLowerCase() && x.id !== r.id,
    )
    if (clash) return Promise.reject(new KeyTakenError(r.key))
    const saved = requirementSchema.parse({ ...r, id: r.id ?? newId("r") })
    const i = db.requirements.findIndex((x) => x.id === saved.id)
    if (i >= 0) db.requirements[i] = saved
    else db.requirements.push(saved)
    return delay(saved)
  },
  deleteRequirement: (id: string) => {
    db.requirements = db.requirements.filter((r) => r.id !== id)
    db.links = db.links.filter((l) => l.requirementId !== id)
    return delay(true)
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
      for (const key of c.requirementKeys) {
        const req = db.requirements.find((r) => r.key === key && r.projectId === c.projectId)
        if (req) db.links.push({ requirementId: req.id, testCaseId: saved.id })
      }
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

  usageToday: () => delay({ calls: mockUsageToday, limits: mockLimits }),
  testConnection: () => delay({ ok: true, model: "mock", latencyMs: 412 }, 900),
}
