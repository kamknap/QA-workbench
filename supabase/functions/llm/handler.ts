/**
 * The llm Edge Function pipeline (SPEC 2.1), written against small interfaces so
 * it can be tested in Deno without Supabase or Gemini. index.ts wires the real ones.
 */
import { z } from "zod"
import { DAY_MS, LLM_LIMITS, MINUTE_MS } from "../_shared/limits.ts"
import {
  LIBRARY_LOAD_LIMIT,
  type LlmErrorBody,
  type LlmErrorCode,
  type LlmLimitReason,
  llmRequestSchema,
  MAX_IMAGE_BYTES,
  MAX_IMAGES,
  type OutputLanguage,
  taskContracts,
  type TaskName,
} from "../_shared/tasks.ts"
import type { ProjectContext } from "./prompt.ts"
import type { LibraryCase, SelectedTestCase } from "./tasks/types.ts"
import { type LLMProvider, type Part, ProviderError, UnparseableOutputError } from "./provider.ts"
import { RETRYABLE, withBackoff } from "./retry.ts"
import { tasks } from "./tasks/index.ts"

export interface AuthedUser {
  id: string
  email: string
}

export interface ProjectRow extends ProjectContext {
  id: string
  is_confidential: boolean
}

/** Data access with the caller's JWT: every read and write goes through RLS. */
export interface UserDb {
  getProject(id: string): Promise<ProjectRow | null>
  /** Storage paths of these assets, only those that belong to the project. */
  assetPaths(projectId: string, assetIds: string[]): Promise<string[]>
  /** Titles of the project's requirements (for tasks that must not repeat them). */
  requirementTitles(projectId: string): Promise<string[]>
  /** Key, title and body of these requirements, only those in the project. */
  requirementsByIds(
    projectId: string,
    ids: string[],
  ): Promise<{ key: string; title: string; body: string }[]>
  /** Key, title, preconditions and steps of these test cases, only those in the project. */
  testCasesByIds(projectId: string, ids: string[]): Promise<SelectedTestCase[]>
  /** The project's test cases, newest first, with their linked requirement keys. */
  testCaseLibrary(projectId: string, limit: number): Promise<LibraryCase[]>
  downloadImage(path: string): Promise<{ mimeType: string; bytes: Uint8Array }>
  /** Calls recorded since `sinceIso`. */
  countCalls(sinceIso: string): Promise<number>
  recordUsage(row: {
    project_id: string | null
    task: string
    status: "ok" | "error" | "rate_limited"
    input_tokens: number
    output_tokens: number
    duration_ms: number
  }): Promise<void>
}

export interface Deps {
  /** Null when the request carries no valid user JWT. */
  authenticate(req: Request): Promise<{ user: AuthedUser; db: UserDb } | null>
  /** Null when GEMINI_API_KEY / GEMINI_MODEL are missing and mock mode is off. */
  provider: LLMProvider | null
  /** Optional second model (GEMINI_FALLBACK_MODEL), used once the main one stays at 429/503. */
  fallbackProvider?: LLMProvider | null
  /** Shared per isolate: while `until` is in the future, start with the fallback model. */
  breaker?: { until: number }
  allowedEmails: string[]
  now(): number
  sleep(ms: number): Promise<void>
}

export const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
}

const STATUS: Record<LlmErrorCode, number> = {
  unauthorized: 401,
  forbidden: 403,
  bad_request: 400,
  unknown_task: 400,
  project_not_found: 404,
  confidential_project: 403,
  local_limit: 429,
  rate_limited: 429,
  invalid_model_output: 422,
  provider_error: 502,
  not_configured: 500,
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  })

export class LlmFailure extends Error {
  constructor(
    public code: LlmErrorCode,
    message: string,
    public retryAfter?: number,
    public reason?: LlmLimitReason,
    public detail?: string,
  ) {
    super(message)
  }
}

/** Zod issues as one short line: "files.0.content: Too small…; …". */
export function issuesText(issues: { path: PropertyKey[]; message: string }[]): string {
  return issues
    .slice(0, 3)
    .map((i) => `${i.path.map(String).join(".") || "(root)"}: ${i.message}`)
    .join("; ")
}

const fail = (e: LlmFailure) => {
  const error: LlmErrorBody = { code: e.code, message: e.message }
  if (e.retryAfter !== undefined) error.retryAfter = e.retryAfter
  if (e.reason) error.reason = e.reason
  if (e.detail) error.detail = e.detail
  return json({ error }, STATUS[e.code])
}

/** A provider limit (429, 503, call timeout) as the failure the client sees. */
export function limitFailure(e: ProviderError): LlmFailure {
  const reason: LlmLimitReason = e.status === 503
    ? "overloaded"
    : e.status === 504
    ? "timeout"
    : e.quota ?? "unknown"
  const message = {
    minute: "Gemini per-minute limit reached.",
    daily: "Gemini daily quota for this model is used up.",
    unknown: "Gemini rate limit reached (Gemini did not say which limit).",
    overloaded: "Gemini is overloaded.",
    timeout: "Gemini did not answer in time.",
  }[reason]
  return new LlmFailure("rate_limited", message, e.retryAfter, reason, e.message.slice(0, 500))
}

/** JSON Schema for the model, from the task's Zod output schema. */
export function outputJsonSchema(schema: z.ZodType): Record<string, unknown> {
  const s = z.toJSONSchema(schema, { target: "draft-2020-12", unrepresentable: "any" }) as Record<
    string,
    unknown
  >
  delete s.$schema
  return s
}

/** Keywords left out of the schema sent to the model; Zod still checks all of them. */
const CONSTRAINT_KEYWORDS = new Set([
  "minLength",
  "maxLength",
  "pattern",
  "format",
  "minItems",
  "maxItems",
  "minimum",
  "maximum",
  "exclusiveMinimum",
  "exclusiveMaximum",
  "multipleOf",
])

/**
 * The schema the model gets: types, properties, required fields and enums only.
 * Gemini compiles the response schema into a state machine and rejects schemas
 * with too many states (400 "too many states for serving"); length, size and
 * range bounds are what multiply the states. The full Zod schema still
 * validates every answer, so an answer that breaks a bound is retried as before.
 */
export function modelSchema(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(modelSchema)
  if (!schema || typeof schema !== "object") return schema
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(schema)) {
    if (CONSTRAINT_KEYWORDS.has(k)) continue
    // Inside "properties" the keys are field names, which may look like keywords.
    out[k] = k === "properties" && v && typeof v === "object"
      ? Object.fromEntries(Object.entries(v).map(([f, fs]) => [f, modelSchema(fs)]))
      : modelSchema(v)
  }
  return out
}

function toBase64(bytes: Uint8Array): string {
  let bin = ""
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(bin)
}

/** How long the main model is skipped after it stayed overloaded and the fallback answered. */
export const BREAKER_MS = 5 * 60_000

/** Logs each model call with its duration, so slow answers show up in the function logs. */
async function timed<T>(provider: LLMProvider, fn: () => Promise<T>): Promise<T> {
  const t0 = performance.now()
  try {
    const r = await fn()
    console.info(`llm call model=${provider.model} ok ms=${Math.round(performance.now() - t0)}`)
    return r
  } catch (e) {
    const status = e instanceof ProviderError ? e.status : "error"
    const quota = e instanceof ProviderError && e.quota ? ` quota=${e.quota}` : ""
    console.info(
      `llm call model=${provider.model} status=${status}${quota} ms=${
        Math.round(performance.now() - t0)
      } message=${JSON.stringify(messageOf(e).slice(0, 300))}`,
    )
    throw e
  }
}

/** Readable text for any thrown value; supabase-js errors are plain objects, not Errors. */
export function messageOf(e: unknown): string {
  if (e instanceof Error) return e.message
  if (e && typeof e === "object" && typeof (e as { message?: unknown }).message === "string") {
    return (e as { message: string }).message
  }
  return typeof e === "string" ? e : JSON.stringify(e)
}

export async function handle(req: Request, deps: Deps): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS_HEADERS })
  if (req.method !== "POST") return fail(new LlmFailure("bad_request", "Use POST."))

  // 1. Authenticate and check the allowlist.
  const auth = await deps.authenticate(req)
  if (!auth) return fail(new LlmFailure("unauthorized", "Sign in again."))
  const { user, db } = auth
  if (!deps.allowedEmails.includes(user.email.toLowerCase())) {
    return fail(new LlmFailure("forbidden", "This account may not use AI features."))
  }

  // 2. Validate the envelope, the task name and the task input.
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return fail(new LlmFailure("bad_request", "Body must be JSON."))
  }
  const envelope = llmRequestSchema.safeParse(body)
  if (!envelope.success) return fail(new LlmFailure("bad_request", z.prettifyError(envelope.error)))
  const { task: taskName, projectId, outputLanguage } = envelope.data
  if (!(taskName in taskContracts)) {
    return fail(new LlmFailure("unknown_task", `Unknown task "${taskName}".`))
  }
  const name = taskName as TaskName
  const contract = taskContracts[name]
  const input = contract.input.safeParse(envelope.data.input ?? {})
  if (!input.success) return fail(new LlmFailure("bad_request", z.prettifyError(input.error)))

  const started = deps.now()
  try {
    return await run(name, input.data, projectId, outputLanguage, deps.provider, db, deps, started)
  } catch (e) {
    const failure = e instanceof LlmFailure ? e : new LlmFailure("provider_error", messageOf(e))
    // Rejections before the model call (limits, confidential, missing project) are not usage.
    if (
      !["project_not_found", "confidential_project", "local_limit", "not_configured", "bad_request"]
        .includes(failure.code)
    ) {
      await db.recordUsage({
        project_id: projectId,
        task: name,
        status: failure.code === "rate_limited" ? "rate_limited" : "error",
        input_tokens: 0,
        output_tokens: 0,
        duration_ms: deps.now() - started,
      }).catch(() => {})
    }
    return fail(failure)
  }
}

async function run(
  name: TaskName,
  input: unknown,
  projectId: string | null,
  outputLanguage: OutputLanguage,
  provider: LLMProvider | null,
  db: UserDb,
  deps: Deps,
  started: number,
): Promise<Response> {
  const contract = taskContracts[name]

  // 3. Load the project through RLS; refuse confidential projects.
  let project: ProjectRow | null = null
  if (contract.needsProject) {
    if (!projectId) throw new LlmFailure("bad_request", "projectId is required for this task.")
    project = await db.getProject(projectId)
    if (!project) throw new LlmFailure("project_not_found", "Project not found.")
    if (project.is_confidential) {
      throw new LlmFailure(
        "confidential_project",
        "This project is marked confidential; AI features are disabled for it.",
      )
    }
  }

  // 10. Per-user safety limits, counted from llm_usage.
  const now = deps.now()
  const [lastMinute, lastDay] = await Promise.all([
    db.countCalls(new Date(now - MINUTE_MS).toISOString()),
    db.countCalls(new Date(now - DAY_MS).toISOString()),
  ])
  if (lastMinute >= LLM_LIMITS.perMinute) {
    throw new LlmFailure(
      "local_limit",
      `Limit of ${LLM_LIMITS.perMinute} AI calls per minute reached.`,
      60,
    )
  }
  if (lastDay >= LLM_LIMITS.perDay) {
    throw new LlmFailure(
      "local_limit",
      `Limit of ${LLM_LIMITS.perDay} AI calls per 24 hours reached.`,
    )
  }

  if (!provider) {
    throw new LlmFailure(
      "not_configured",
      "GEMINI_API_KEY and GEMINI_MODEL must be set as function secrets.",
    )
  }

  // 4–5. Build the prompt server-side; attach images from Storage.
  const assetIds = (input as { assetIds?: string[] }).assetIds ?? []
  const images = assetIds.length && project ? await db.assetPaths(project.id, assetIds) : []
  if (images.length > MAX_IMAGES) {
    throw new LlmFailure("bad_request", `At most ${MAX_IMAGES} images.`)
  }
  const task = tasks[name]
  const requirements = task.usesRequirements && project
    ? await db.requirementTitles(project.id)
    : []
  const wanted: string[] = project
    // deno-lint-ignore no-explicit-any
    ? [...new Set<string>((task as any).selectedRequirementIds?.(input) ?? [])]
    : []
  const selected = wanted.length > 0 ? await db.requirementsByIds(project!.id, wanted) : []
  if (selected.length !== wanted.length) {
    throw new LlmFailure("bad_request", "A requirement was not found in this project.")
  }
  const wantedCases: string[] = project
    // deno-lint-ignore no-explicit-any
    ? [...new Set<string>((task as any).selectedTestCaseIds?.(input) ?? [])]
    : []
  const testCases = wantedCases.length > 0 ? await db.testCasesByIds(project!.id, wantedCases) : []
  if (testCases.length !== wantedCases.length) {
    throw new LlmFailure("bad_request", "A test case was not found in this project.")
  }
  const library = task.usesTestCaseLibrary && project
    ? await db.testCaseLibrary(project.id, LIBRARY_LOAD_LIMIT)
    : []
  const ctx = {
    input,
    project,
    outputLanguage,
    images,
    requirements,
    selected,
    testCases,
    library,
  }
  // deno-lint-ignore no-explicit-any
  const built = (task as any).build(ctx)
  const parts: Part[] = [...built.parts]
  for (const path of built.imagePaths as string[]) {
    const img = await db.downloadImage(path)
    if (img.bytes.byteLength > MAX_IMAGE_BYTES) {
      throw new LlmFailure("bad_request", "An image is larger than 4 MB.")
    }
    parts.push({ image: { mimeType: img.mimeType, base64: toBase64(img.bytes) } })
  }
  const schema = modelSchema(outputJsonSchema(contract.output)) as Record<string, unknown>

  // 6–8. Call the model; validate; one retry on invalid output; backoff on 429/503.
  let inputTokens = 0
  let outputTokens = 0
  let data: unknown
  // The model that answers; switches to the fallback when the main one is overloaded.
  const fallback = deps.fallbackProvider ?? null
  const breaker = deps.breaker
  let active = fallback && breaker && deps.now() < breaker.until ? fallback : provider
  // Why the last answer was refused, for the logs and the error's detail.
  let invalidReason = ""
  for (let attempt = 0; attempt < 2 && data === undefined; attempt++) {
    let result
    try {
      result = await withBackoff(
        () =>
          timed(active, () =>
            active.generate({
              system: built.system,
              parts,
              schema,
              meta: { task: name, outputLanguage },
            })),
        // With a fallback ready, give up on the main model sooner.
        {
          retries: fallback ? 1 : 2,
          baseMs: 1000,
          maxWaitMs: 8000,
          sleep: deps.sleep,
        },
      )
    } catch (e) {
      if (e instanceof UnparseableOutputError) {
        invalidReason = "the answer was not valid JSON"
        continue
      }
      if (e instanceof ProviderError && RETRYABLE.has(e.status)) {
        if (fallback && active !== fallback) {
          // Skip the main model for a while instead of waiting on it again.
          if (breaker) breaker.until = deps.now() + BREAKER_MS
          active = fallback
          attempt-- // the switch is not one of the two validation attempts
          continue
        }
        throw limitFailure(e)
      }
      throw new LlmFailure("provider_error", messageOf(e))
    }
    inputTokens += result.usage.inputTokens
    outputTokens += result.usage.outputTokens
    const parsed = contract.output.safeParse(result.json)
    if (!parsed.success) {
      invalidReason = issuesText(parsed.error.issues)
      console.error(`llm ${name}: invalid output (attempt ${attempt + 1}): ${invalidReason}`)
      continue
    }
    // deno-lint-ignore no-explicit-any
    const checked = (task as any).check?.(ctx, parsed.data) ?? { ok: true, output: parsed.data }
    if (checked.ok) data = checked.output
    else {
      invalidReason = checked.error
      console.error(`llm ${name}: check failed (attempt ${attempt + 1}): ${invalidReason}`)
    }
  }
  if (data === undefined) {
    throw new LlmFailure(
      "invalid_model_output",
      "The model's answer did not match the expected format, also after one automatic retry.",
      undefined,
      undefined,
      invalidReason.slice(0, 300) || undefined,
    )
  }

  // 9. Record usage.
  const durationMs = deps.now() - started
  await db.recordUsage({
    project_id: project?.id ?? null,
    task: name,
    status: "ok",
    input_tokens: inputTokens,
    output_tokens: outputTokens,
    duration_ms: durationMs,
  })
  return json({
    data,
    usage: { inputTokens, outputTokens, durationMs, model: active.model, mock: active.mock },
  })
}
