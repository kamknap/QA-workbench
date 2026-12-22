/**
 * Supabase-backed data API. Every function returns validated domain objects
 * (src/lib/schemas.ts); rows are mapped from snake_case here and nowhere else.
 * RLS limits every query to the signed-in user's rows, so no owner filter is needed.
 */
import { z } from "zod"
import { DAY_MS, LLM_LIMITS } from "@shared/limits.ts"
import {
  codeFileSchema,
  codegenOutputSchema,
  apiGenerateOutputSchema,
  regressionOutputSchema,
  debugAnalyzeOutputSchema,
  httpMethodSchema,
  requirementReviewOutputSchema,
  type RequirementReview,
} from "@shared/tasks.ts"
import { fieldDefSchema } from "@shared/testdata.ts"
import type { Database, Json } from "@/lib/database.types"
import {
  bugReportSchema,
  bugStatusChangeSchema,
  llmUsageSchema,
  projectAssetSchema,
  projectSchema,
  requirementSchema,
  testCaseSchema,
  type BugReport,
  type BugReportDraft,
  type BugStatus,
  type BugStatusChange,
  type Project,
  type ProjectAsset,
  type Requirement,
  type ApiSuiteRecord,
  type DebugSessionRecord,
  type RegressionRunRecord,
  type TestDataSetRecord,
  type GeneratedCodeRecord,
  type RequirementReviewRecord,
  type RequirementTestLink,
  type TestCase,
} from "@/lib/schemas"
import { nextBugKey, nextRequirementKey, nextTestCaseKey } from "@/lib/requirement-key"
import { currentUserId, supabase } from "@/lib/supabase"

type Tables = Database["public"]["Tables"]
type ProjectRow = Tables["projects"]["Row"]
type AssetRow = Tables["project_assets"]["Row"]
type RequirementRow = Tables["requirements"]["Row"]
type BugReportRow = Tables["bug_reports"]["Row"]
type BugStatusChangeRow = Tables["bug_status_changes"]["Row"]
type TestCaseRow = Tables["test_cases"]["Row"]
type TestCaseWithLinks = TestCaseRow & {
  requirement_test_links: { requirements: { key: string } | null }[]
}

/** A new test case: everything but the id, key and project, plus the requirements it covers. */
export type NewTestCase = Omit<TestCase, "id" | "key" | "projectId" | "requirementKeys"> & {
  requirementIds: string[]
}

/** The fields of a test case to create, without its id, key and project. */
export const toNewTestCase = (tc: TestCase, requirementIds: string[]): NewTestCase => ({
  title: tc.title,
  preconditions: tc.preconditions,
  steps: tc.steps,
  type: tc.type,
  technique: tc.technique,
  priority: tc.priority,
  tags: tc.tags,
  status: tc.status,
  generated: tc.generated,
  rationale: tc.rationale,
  requirementIds,
})

const TEST_CASE_SELECT = "*, requirement_test_links(requirements(key))"

export const SCREENSHOT_BUCKET = "screenshots"
/** Signed URLs for screenshots live this long (seconds). */
const SIGNED_URL_TTL = 60 * 60

export interface ReviewScore {
  requirementId: string
  score: number
  createdAt: string
}

export interface SaveBugReport {
  id?: string
  projectId: string
  rawNotes: string
  draft: BugReportDraft
  assetIds: string[]
  /** True when the content came from the model, false for manual entry. */
  generated: boolean
  /** Jira Markdown in the output language, kept with the row for exports. */
  markdown: string
}

/** A requirement key that another requirement of the project already uses. */
export class KeyTakenError extends Error {
  constructor(public key: string) {
    super(`Key ${key} is already used in this project.`)
  }
}

/**
 * Throws the Supabase error, keeping its message and code. Without an error the
 * client returns the data (null only for writes that select nothing).
 */
function check<T>(res: { data: T | null; error: { message: string; code?: string } | null }): T {
  if (res.error) throw Object.assign(new Error(res.error.message), { code: res.error.code })
  return res.data as T
}

const pairs = z.array(z.object({ name: z.string(), details: z.string() }))

export function projectFromRow(r: ProjectRow): Project {
  return projectSchema.parse({
    id: r.id,
    name: r.name,
    description: r.description,
    platform: r.platform,
    glossary: r.glossary,
    roles: r.roles,
    environments: pairs.parse(r.environments),
    devices: pairs.parse(r.devices),
    isConfidential: r.is_confidential,
    updatedAt: r.updated_at,
  })
}

export function requirementFromRow(r: RequirementRow): Requirement {
  return requirementSchema.parse({
    id: r.id,
    projectId: r.project_id,
    key: r.key,
    title: r.title,
    body: r.body,
  })
}

export function bugReportFromRow(r: BugReportRow): BugReport {
  return bugReportSchema.parse({
    id: r.id,
    projectId: r.project_id,
    rawNotes: r.raw_notes,
    title: r.title,
    steps: r.steps,
    expected: r.expected,
    actual: r.actual,
    environment: r.environment,
    severity: r.severity,
    priority: r.priority,
    notesForReporter: r.notes_for_reporter,
    assetIds: r.asset_ids,
    generated: r.generated,
    key: r.key,
    status: r.status,
    statusChangedAt: r.status_changed_at,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  })
}

export function testCaseFromRow(r: TestCaseWithLinks): TestCase {
  return testCaseSchema.parse({
    id: r.id,
    projectId: r.project_id,
    key: r.key,
    title: r.title,
    preconditions: r.preconditions,
    steps: r.steps,
    type: r.type,
    technique: r.technique,
    priority: r.priority,
    tags: r.tags,
    status: r.status,
    generated: r.generated,
    rationale: r.rationale,
    requirementKeys: (r.requirement_test_links ?? [])
      .map((l) => l.requirements?.key)
      .filter((k): k is string => !!k)
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
  })
}

const testCaseValues = (tc: Omit<NewTestCase, "requirementIds">) => ({
  title: tc.title.trim(),
  preconditions: tc.preconditions,
  steps: tc.steps,
  type: tc.type,
  technique: tc.technique,
  priority: tc.priority,
  tags: [...new Set(tc.tags.map((t) => t.trim()).filter(Boolean))],
  status: tc.status,
  generated: tc.generated,
  rationale: tc.rationale,
})

function statusChangeFromRow(r: BugStatusChangeRow): BugStatusChange {
  return bugStatusChangeSchema.parse({
    id: r.id,
    bugId: r.bug_id,
    fromStatus: r.from_status,
    toStatus: r.to_status,
    createdAt: r.created_at,
  })
}

function assetFromRow(r: AssetRow, url: string): ProjectAsset {
  return projectAssetSchema.parse({
    id: r.id,
    projectId: r.project_id,
    storagePath: r.storage_path,
    url,
    caption: r.caption,
  })
}

/** Lists every object under a Storage folder (the API pages by 100). */
async function listStorageFolder(prefix: string): Promise<string[]> {
  const paths: string[] = []
  for (let offset = 0; ; offset += 100) {
    const items = check(
      await supabase.storage.from(SCREENSHOT_BUCKET).list(prefix, { limit: 100, offset }),
    )
    paths.push(...items.filter((i) => i.id).map((i) => `${prefix}/${i.name}`))
    if (items.length < 100) return paths
  }
}

const savedDebugInputSchema = z.object({
  code: z.string(),
  error: z.string(),
  logs: z.string(),
  assetId: z.string().nullable(),
})
const savedApiOperationsSchema = z.array(
  z.object({
    id: z.string(),
    method: httpMethodSchema,
    path: z.string(),
    summary: z.string(),
    statuses: z.array(z.number()),
    secured: z.boolean(),
  }),
)
const savedRowsSchema = z.array(z.array(z.string()))
const savedDesignedRowsSchema = z.array(
  z.object({
    field: z.string(),
    label: z.string(),
    valid: z.boolean(),
    rule: z.string().nullable(),
    values: z.array(z.string()),
  }),
)
const savedTestDataSchema = z.object({
  fields: z.array(fieldDefSchema),
  valid: savedRowsSchema,
  boundary: savedDesignedRowsSchema,
  invalid: savedDesignedRowsSchema,
  notes: z.array(z.string()),
})
const savedCodeResultSchema = codegenOutputSchema.omit({ files: true })

export const api = {
  // ---- projects -------------------------------------------------------------
  listProjects: async (): Promise<Project[]> =>
    check(await supabase.from("projects").select("*").order("created_at")).map(projectFromRow),

  createProject: async (name: string): Promise<Project> =>
    projectFromRow(check(await supabase.from("projects").insert({ name }).select().single())),

  saveProject: async (p: Project): Promise<Project> =>
    projectFromRow(
      check(
        await supabase
          .from("projects")
          .update({
            name: p.name,
            description: p.description,
            platform: p.platform,
            glossary: p.glossary,
            roles: p.roles,
            environments: p.environments,
            devices: p.devices,
            is_confidential: p.isConfidential,
          })
          .eq("id", p.id)
          .select()
          .single(),
      ),
    ),

  /**
   * Deletes the project's screenshots from Storage first (SPEC 3), then the row;
   * every child table cascades from it.
   */
  deleteProject: async (id: string): Promise<void> => {
    const uid = await currentUserId()
    const paths = await listStorageFolder(`${uid}/${id}`)
    if (paths.length) check(await supabase.storage.from(SCREENSHOT_BUCKET).remove(paths))
    check(await supabase.from("projects").delete().eq("id", id))
  },

  // ---- screenshots ----------------------------------------------------------
  listAssets: async (projectId: string): Promise<ProjectAsset[]> => {
    const rows = check(
      await supabase
        .from("project_assets")
        .select("*")
        .eq("project_id", projectId)
        .order("created_at"),
    )
    if (!rows.length) return []
    const signed = check(
      await supabase.storage.from(SCREENSHOT_BUCKET).createSignedUrls(
        rows.map((r) => r.storage_path),
        SIGNED_URL_TTL,
      ),
    )
    const urls = new Map(signed.map((s) => [s.path, s.signedUrl]))
    return rows.map((r) => assetFromRow(r, urls.get(r.storage_path) ?? ""))
  },

  /** Uploads an already resized image and records it. Rolls the file back if the row fails. */
  uploadAsset: async (projectId: string, file: Blob, caption: string): Promise<ProjectAsset> => {
    const uid = await currentUserId()
    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg"
    const path = `${uid}/${projectId}/${crypto.randomUUID()}.${ext}`
    const bucket = supabase.storage.from(SCREENSHOT_BUCKET)
    check(await bucket.upload(path, file, { contentType: file.type, upsert: false }))
    const res = await supabase
      .from("project_assets")
      .insert({ project_id: projectId, storage_path: path, caption })
      .select()
      .single()
    if (res.error) {
      await bucket.remove([path])
      check(res)
    }
    const signed = check(await bucket.createSignedUrl(path, SIGNED_URL_TTL))
    return assetFromRow(check(res), signed.signedUrl)
  },

  updateAssetCaption: async (id: string, caption: string): Promise<void> => {
    check(await supabase.from("project_assets").update({ caption }).eq("id", id))
  },

  deleteAsset: async (asset: Pick<ProjectAsset, "id" | "storagePath">): Promise<void> => {
    check(await supabase.storage.from(SCREENSHOT_BUCKET).remove([asset.storagePath]))
    check(await supabase.from("project_assets").delete().eq("id", asset.id))
  },

  // ---- requirements ---------------------------------------------------------
  listRequirements: async (projectId: string): Promise<Requirement[]> =>
    check(
      await supabase
        .from("requirements")
        .select("*")
        .eq("project_id", projectId)
        .order("created_at"),
    ).map(requirementFromRow),

  /** Create (no id) or update a requirement. Keys are unique per project, case-insensitive. */
  saveRequirement: async (r: Omit<Requirement, "id"> & { id?: string }): Promise<Requirement> => {
    const values = { project_id: r.projectId, key: r.key.trim(), title: r.title, body: r.body }
    const res = r.id
      ? await supabase.from("requirements").update(values).eq("id", r.id).select().single()
      : await supabase.from("requirements").insert(values).select().single()
    // 23505 = unique_violation on (project_id, lower(key))
    if (res.error?.code === "23505") throw new KeyTakenError(values.key)
    return requirementFromRow(check(res))
  },

  /** Adds a requirement under the next free REQ-n (suggestions, SPEC 5.0a); retries once on a key race. */
  addRequirement: async (projectId: string, title: string, body: string): Promise<Requirement> => {
    for (let attempt = 0; ; attempt++) {
      const keys = check(
        await supabase.from("requirements").select("key").eq("project_id", projectId),
      ).map((r) => r.key)
      const res = await supabase
        .from("requirements")
        .insert({ project_id: projectId, key: nextRequirementKey(keys), title, body })
        .select()
        .single()
      if (res.error?.code === "23505" && attempt === 0) continue
      return requirementFromRow(check(res))
    }
  },

  // ---- requirement reviews (SPEC 5.5) ------------------------------------------
  /** The project's latest reviews, newest first. */
  listReviews: async (projectId: string, limit = 20): Promise<RequirementReviewRecord[]> =>
    check(
      await supabase
        .from("requirement_reviews")
        .select("*, requirements(key)")
        .eq("project_id", projectId)
        .order("created_at", { ascending: false })
        .limit(limit),
    ).flatMap((r) => {
      // Rows are written from validated output; skip one that no longer parses.
      const result = requirementReviewOutputSchema.safeParse(r.result)
      if (!result.success) return []
      return [
        {
          id: r.id,
          projectId: r.project_id,
          requirementId: r.requirement_id,
          requirementKey: r.requirements?.key ?? null,
          inputText: r.input_text,
          result: result.data,
          outputLanguage: r.output_language === "pl" ? ("pl" as const) : ("en" as const),
          createdAt: r.created_at,
        },
      ]
    }),

  /** Score and time of every review linked to a requirement (for the list badge). */
  listReviewScores: async (projectId: string): Promise<ReviewScore[]> =>
    check(
      await supabase
        .from("requirement_reviews")
        .select("requirement_id, testability_score, created_at")
        .eq("project_id", projectId)
        .not("requirement_id", "is", null)
        .order("created_at", { ascending: false })
        .limit(1000),
    ).map((r) => ({
      requirementId: r.requirement_id!,
      score: r.testability_score,
      createdAt: r.created_at,
    })),

  saveReview: async (v: {
    projectId: string
    requirementId: string | null
    inputText: string
    result: RequirementReview
    outputLanguage: "en" | "pl"
  }): Promise<string> =>
    check<{ id: string }>(
      await supabase
        .from("requirement_reviews")
        .insert({
          project_id: v.projectId,
          requirement_id: v.requirementId,
          input_text: v.inputText,
          result: v.result,
          testability_score: v.result.testabilityScore,
          output_language: v.outputLanguage,
        })
        .select("id")
        .single(),
    ).id,

  /** Links a review of pasted text to the requirement saved from it. */
  linkReview: async (id: string, requirementId: string): Promise<void> => {
    check(
      await supabase
        .from("requirement_reviews")
        .update({ requirement_id: requirementId })
        .eq("id", id),
    )
  },

  deleteReview: async (id: string): Promise<void> => {
    check(await supabase.from("requirement_reviews").delete().eq("id", id))
  },

  // ---- generated code (SPEC 5.6) -------------------------------------------------
  /** The project's latest generations, newest first. */
  listGeneratedCode: async (projectId: string, limit = 20): Promise<GeneratedCodeRecord[]> =>
    check(
      await supabase
        .from("generated_code")
        .select("*")
        .eq("project_id", projectId)
        .order("created_at", { ascending: false })
        .limit(limit),
    ).flatMap((r) => {
      // Rows are written from validated output; skip one that no longer parses.
      const files = codeFileSchema.array().safeParse(r.files)
      const result = savedCodeResultSchema.safeParse(r.result)
      if (!files.success || !result.success) return []
      return [
        {
          id: r.id,
          projectId: r.project_id,
          testCaseIds: r.test_case_ids,
          scenarioText: r.scenario_text,
          platform: r.platform,
          framework: r.framework as GeneratedCodeRecord["framework"],
          target: r.target as GeneratedCodeRecord["target"],
          structureText: r.structure_text,
          files: files.data,
          result: result.data,
          outputLanguage: r.output_language === "pl" ? ("pl" as const) : ("en" as const),
          createdAt: r.created_at,
        },
      ]
    }),

  saveGeneratedCode: async (v: Omit<GeneratedCodeRecord, "id" | "createdAt">): Promise<string> =>
    check<{ id: string }>(
      await supabase
        .from("generated_code")
        .insert({
          project_id: v.projectId,
          test_case_ids: v.testCaseIds,
          target: v.target,
          scenario_text: v.scenarioText,
          platform: v.platform,
          framework: v.framework,
          structure_text: v.structureText,
          files: v.files,
          result: v.result,
          output_language: v.outputLanguage,
        })
        .select("id")
        .single(),
    ).id,

  deleteGeneratedCode: async (id: string): Promise<void> => {
    check(await supabase.from("generated_code").delete().eq("id", id))
  },

  listDebugSessions: async (projectId: string, limit = 20): Promise<DebugSessionRecord[]> =>
    check(
      await supabase
        .from("debug_sessions")
        .select("*")
        .eq("project_id", projectId)
        .order("created_at", { ascending: false })
        .limit(limit),
    ).flatMap((r) => {
      // Rows are written from validated output; skip one that no longer parses.
      const input = savedDebugInputSchema.safeParse(r.input)
      const result = debugAnalyzeOutputSchema.safeParse(r.result)
      if (!input.success || !result.success) return []
      return [
        {
          id: r.id,
          projectId: r.project_id,
          platform: r.platform,
          input: input.data,
          result: result.data,
          outputLanguage: r.output_language === "pl" ? ("pl" as const) : ("en" as const),
          createdAt: r.created_at,
        },
      ]
    }),

  saveDebugSession: async (v: Omit<DebugSessionRecord, "id" | "createdAt">): Promise<string> =>
    check<{ id: string }>(
      await supabase
        .from("debug_sessions")
        .insert({
          project_id: v.projectId,
          platform: v.platform,
          input: v.input,
          result: v.result,
          category: v.result.category,
          output_language: v.outputLanguage,
        })
        .select("id")
        .single(),
    ).id,

  deleteDebugSession: async (id: string): Promise<void> => {
    check(await supabase.from("debug_sessions").delete().eq("id", id))
  },

  // ---- regression runs ------------------------------------------------------
  listRegressionRuns: async (projectId: string, limit = 20): Promise<RegressionRunRecord[]> =>
    check(
      await supabase
        .from("regression_runs")
        .select("*")
        .eq("project_id", projectId)
        .order("created_at", { ascending: false })
        .limit(limit),
    ).flatMap((r) => {
      const result = regressionOutputSchema.safeParse(r.result)
      if (!result.success) return []
      return [
        {
          id: r.id,
          projectId: r.project_id,
          changeText: r.change_text,
          requirementIds: r.requirement_ids,
          result: result.data,
          outputLanguage: r.output_language === "pl" ? ("pl" as const) : ("en" as const),
          createdAt: r.created_at,
        },
      ]
    }),

  saveRegressionRun: async (v: Omit<RegressionRunRecord, "id" | "createdAt">): Promise<string> =>
    check<{ id: string }>(
      await supabase
        .from("regression_runs")
        .insert({
          project_id: v.projectId,
          change_text: v.changeText,
          requirement_ids: v.requirementIds,
          result: v.result,
          output_language: v.outputLanguage,
        })
        .select("id")
        .single(),
    ).id,

  deleteRegressionRun: async (id: string): Promise<void> => {
    check(await supabase.from("regression_runs").delete().eq("id", id))
  },

  // ---- test data sets -------------------------------------------------------
  listTestDataSets: async (projectId: string, limit = 20): Promise<TestDataSetRecord[]> =>
    check(
      await supabase
        .from("test_data_sets")
        .select("*")
        .eq("project_id", projectId)
        .order("created_at", { ascending: false })
        .limit(limit),
    ).flatMap((r) => {
      const saved = savedTestDataSchema.safeParse({
        fields: r.fields,
        valid: r.valid_rows,
        boundary: r.boundary_rows,
        invalid: r.invalid_rows,
        notes: r.notes,
      })
      if (!saved.success) return []
      return [
        {
          id: r.id,
          projectId: r.project_id,
          fields: saved.data.fields,
          purpose: r.purpose,
          validRows: saved.data.valid,
          boundaryRows: saved.data.boundary as TestDataSetRecord["boundaryRows"],
          invalidRows: saved.data.invalid as TestDataSetRecord["invalidRows"],
          notes: saved.data.notes,
          aiUsed: r.ai_used,
          outputLanguage: r.output_language === "pl" ? ("pl" as const) : ("en" as const),
          createdAt: r.created_at,
        },
      ]
    }),

  saveTestDataSet: async (v: Omit<TestDataSetRecord, "id" | "createdAt">): Promise<string> =>
    check<{ id: string }>(
      await supabase
        .from("test_data_sets")
        .insert({
          project_id: v.projectId,
          fields: v.fields as unknown as Json[],
          purpose: v.purpose,
          valid_rows: v.validRows,
          boundary_rows: v.boundaryRows as unknown as Json[],
          invalid_rows: v.invalidRows as unknown as Json[],
          notes: v.notes,
          ai_used: v.aiUsed,
          output_language: v.outputLanguage,
        })
        .select("id")
        .single(),
    ).id,

  deleteTestDataSet: async (id: string): Promise<void> => {
    check(await supabase.from("test_data_sets").delete().eq("id", id))
  },

  // ---- API suites -----------------------------------------------------------
  listApiSuites: async (projectId: string, limit = 20): Promise<ApiSuiteRecord[]> =>
    check(
      await supabase
        .from("api_suites")
        .select("*")
        .eq("project_id", projectId)
        .order("created_at", { ascending: false })
        .limit(limit),
    ).flatMap((r) => {
      // Rows are written from validated output; skip one that no longer parses.
      const operations = savedApiOperationsSchema.safeParse(r.operations)
      const result = apiGenerateOutputSchema.safeParse(r.result)
      if (!operations.success || !result.success) return []
      return [
        {
          id: r.id,
          projectId: r.project_id,
          sourceKind: r.source_kind === "curl" ? ("curl" as const) : ("openapi" as const),
          sourceText: r.source_text,
          title: r.title,
          baseUrl: r.base_url,
          operations: operations.data,
          result: result.data,
          outputLanguage: r.output_language === "pl" ? ("pl" as const) : ("en" as const),
          createdAt: r.created_at,
        },
      ]
    }),

  saveApiSuite: async (v: Omit<ApiSuiteRecord, "id" | "createdAt">): Promise<string> =>
    check<{ id: string }>(
      await supabase
        .from("api_suites")
        .insert({
          project_id: v.projectId,
          source_kind: v.sourceKind,
          source_text: v.sourceText.length <= 200000 ? v.sourceText : "",
          title: v.title.slice(0, 200),
          base_url: v.baseUrl.slice(0, 500),
          operations: v.operations as unknown as Json[],
          result: v.result,
          case_count: v.result.testCases.length,
          output_language: v.outputLanguage,
        })
        .select("id")
        .single(),
    ).id,

  deleteApiSuite: async (id: string): Promise<void> => {
    check(await supabase.from("api_suites").delete().eq("id", id))
  },

  deleteRequirement: async (id: string): Promise<void> => {
    check(await supabase.from("requirements").delete().eq("id", id))
  },

  // ---- bug reports ----------------------------------------------------------
  /** All bugs of the project, newest first (the tracker filters them in code). */
  listBugReports: async (projectId: string): Promise<BugReport[]> =>
    check(
      await supabase
        .from("bug_reports")
        .select("*")
        .eq("project_id", projectId)
        .order("created_at", { ascending: false }),
    ).map(bugReportFromRow),

  /** Inserts a new report, or updates it when `id` is given (reopened from history). */
  saveBugReport: async (v: SaveBugReport): Promise<BugReport> => {
    const values = {
      project_id: v.projectId,
      raw_notes: v.rawNotes,
      title: v.draft.title.trim(),
      steps: v.draft.steps.map((s) => s.trim()).filter(Boolean),
      expected: v.draft.expected,
      actual: v.draft.actual,
      environment: v.draft.environment,
      severity: v.draft.severity,
      priority: v.draft.priority,
      notes_for_reporter: v.draft.notesForReporter,
      asset_ids: v.assetIds,
      generated: v.generated,
      markdown: v.markdown,
    }
    if (v.id) {
      const res = await supabase.from("bug_reports").update(values).eq("id", v.id).select().single()
      return bugReportFromRow(check(res))
    }
    // New bug: next free BUG-n of the project (SPEC 5.1a). The unique index catches
    // a parallel save; one retry with fresh keys covers it.
    for (let attempt = 0; ; attempt++) {
      const keys = check(
        await supabase.from("bug_reports").select("key").eq("project_id", v.projectId),
      ).map((r) => r.key)
      const res = await supabase
        .from("bug_reports")
        .insert({ ...values, key: nextBugKey(keys) })
        .select()
        .single()
      if (res.error?.code === "23505" && attempt === 0) continue
      return bugReportFromRow(check(res))
    }
  },

  /** Changes only the status; the database records the change in the history. */
  setBugStatus: async (id: string, status: BugStatus): Promise<BugReport> =>
    bugReportFromRow(
      check(await supabase.from("bug_reports").update({ status }).eq("id", id).select().single()),
    ),

  bugStatusHistory: async (bugId: string): Promise<BugStatusChange[]> =>
    check(
      await supabase.from("bug_status_changes").select("*").eq("bug_id", bugId).order("created_at"),
    ).map(statusChangeFromRow),

  deleteBugReport: async (id: string): Promise<void> => {
    check(await supabase.from("bug_reports").delete().eq("id", id))
  },

  // ---- test cases (SPEC 5.3a) ----------------------------------------------
  listTestCases: async (projectId: string): Promise<TestCase[]> =>
    check(
      await supabase
        .from("test_cases")
        .select(TEST_CASE_SELECT)
        .eq("project_id", projectId)
        .order("key"),
    ).map((r) => testCaseFromRow(r as unknown as TestCaseWithLinks)),

  /**
   * Inserts test cases under the next free TC-nnn keys, in order, and links
   * them to their requirements. One retry with fresh keys covers a parallel save.
   */
  createTestCases: async (projectId: string, cases: NewTestCase[]): Promise<TestCase[]> => {
    if (cases.length === 0) return []
    const insert = async () => {
      for (let attempt = 0; ; attempt++) {
        const keys = check(
          await supabase.from("test_cases").select("key").eq("project_id", projectId),
        ).map((r) => r.key)
        const values = cases.map((tc) => {
          const key = nextTestCaseKey(keys)
          keys.push(key)
          return { ...testCaseValues(tc), project_id: projectId, key }
        })
        const res = await supabase.from("test_cases").insert(values).select("id")
        if (res.error?.code === "23505" && attempt === 0) continue
        return check(res)
      }
    }
    const rows = await insert()
    const links = rows.flatMap((r, i) =>
      cases[i]!.requirementIds.map((requirement_id) => ({
        project_id: projectId,
        requirement_id,
        test_case_id: r.id,
      })),
    )
    if (links.length) check(await supabase.from("requirement_test_links").insert(links))
    const ids = rows.map((r) => r.id)
    const saved = check(
      await supabase.from("test_cases").select(TEST_CASE_SELECT).in("id", ids).order("key"),
    )
    return saved.map((r) => testCaseFromRow(r as unknown as TestCaseWithLinks))
  },

  /** Saves every field and replaces the case's requirement links. */
  updateTestCase: async (tc: TestCase, requirementIds: string[]): Promise<void> => {
    check(await supabase.from("test_cases").update(testCaseValues(tc)).eq("id", tc.id))
    const current = check(
      await supabase
        .from("requirement_test_links")
        .select("requirement_id")
        .eq("test_case_id", tc.id),
    ).map((l) => l.requirement_id)
    const remove = current.filter((id) => !requirementIds.includes(id))
    const add = requirementIds.filter((id) => !current.includes(id))
    if (remove.length)
      check(
        await supabase
          .from("requirement_test_links")
          .delete()
          .eq("test_case_id", tc.id)
          .in("requirement_id", remove),
      )
    if (add.length)
      check(
        await supabase.from("requirement_test_links").insert(
          add.map((requirement_id) => ({
            project_id: tc.projectId,
            requirement_id,
            test_case_id: tc.id,
          })),
        ),
      )
  },

  setTestCaseStatus: async (ids: string[], status: TestCase["status"]): Promise<number> =>
    check(await supabase.from("test_cases").update({ status }).in("id", ids).select("id")).length,

  deleteTestCases: async (ids: string[]): Promise<number> =>
    check(await supabase.from("test_cases").delete().in("id", ids).select("id")).length,

  listLinks: async (projectId: string): Promise<RequirementTestLink[]> =>
    check(
      await supabase
        .from("requirement_test_links")
        .select("requirement_id, test_case_id")
        .eq("project_id", projectId),
    ).map((l) => ({ requirementId: l.requirement_id, testCaseId: l.test_case_id })),

  /** Links or unlinks one requirement and test case (Coverage). */
  setLink: async (projectId: string, link: RequirementTestLink, linked: boolean): Promise<void> => {
    if (linked) {
      check(
        await supabase.from("requirement_test_links").upsert(
          {
            project_id: projectId,
            requirement_id: link.requirementId,
            test_case_id: link.testCaseId,
          },
          { onConflict: "requirement_id,test_case_id", ignoreDuplicates: true },
        ),
      )
    } else {
      check(
        await supabase
          .from("requirement_test_links")
          .delete()
          .eq("requirement_id", link.requirementId)
          .eq("test_case_id", link.testCaseId),
      )
    }
  },

  // ---- usage ----------------------------------------------------------------
  /** LLM calls of the last 24 hours, the window the function's daily limit uses. */
  usageToday: async () => {
    const since = new Date(Date.now() - DAY_MS).toISOString()
    const rows = check(
      await supabase
        .from("llm_usage")
        .select("task, status, input_tokens, output_tokens, duration_ms, created_at")
        .gte("created_at", since)
        .order("created_at", { ascending: false }),
    )
    const calls = rows.map((r) =>
      llmUsageSchema.parse({
        task: r.task,
        status: r.status,
        inputTokens: r.input_tokens,
        outputTokens: r.output_tokens,
        durationMs: r.duration_ms,
        createdAt: r.created_at,
      }),
    )
    return { calls, limits: { ...LLM_LIMITS } }
  },
}
