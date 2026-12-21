/**
 * Supabase-backed data API. Every function returns validated domain objects
 * (src/lib/schemas.ts); rows are mapped from snake_case here and nowhere else.
 * RLS limits every query to the signed-in user's rows, so no owner filter is needed.
 */
import { z } from "zod"
import { DAY_MS, LLM_LIMITS } from "@shared/limits.ts"
import type { Database } from "@/lib/database.types"
import {
  bugReportSchema,
  bugStatusChangeSchema,
  llmUsageSchema,
  projectAssetSchema,
  projectSchema,
  requirementSchema,
  type BugReport,
  type BugReportDraft,
  type BugStatus,
  type BugStatusChange,
  type Project,
  type ProjectAsset,
  type Requirement,
} from "@/lib/schemas"
import { nextBugKey, nextRequirementKey } from "@/lib/requirement-key"
import { currentUserId, supabase } from "@/lib/supabase"

type Tables = Database["public"]["Tables"]
type ProjectRow = Tables["projects"]["Row"]
type AssetRow = Tables["project_assets"]["Row"]
type RequirementRow = Tables["requirements"]["Row"]
type BugReportRow = Tables["bug_reports"]["Row"]
type BugStatusChangeRow = Tables["bug_status_changes"]["Row"]

export const SCREENSHOT_BUCKET = "screenshots"
/** Signed URLs for screenshots live this long (seconds). */
const SIGNED_URL_TTL = 60 * 60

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
      await supabase
        .from("bug_status_changes")
        .select("*")
        .eq("bug_id", bugId)
        .order("created_at"),
    ).map(statusChangeFromRow),

  deleteBugReport: async (id: string): Promise<void> => {
    check(await supabase.from("bug_reports").delete().eq("id", id))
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
