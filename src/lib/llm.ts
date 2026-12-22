/**
 * Browser client of the llm Edge Function. Sends only { task, projectId, input,
 * outputLanguage }; prompts live server-side. The output is validated again here
 * with the same Zod schema before anything renders it.
 */
import {
  type LlmErrorBody,
  type LlmErrorCode,
  type LlmLimitReason,
  type LlmUsageInfo,
  type OutputLanguage,
  type TaskInput,
  type TaskName,
  type TaskOutput,
  taskContracts,
} from "@shared/tasks.ts"
import { supabase } from "@/lib/supabase"

/** The deployed function; VITE_LLM_URL overrides it for running the function outside Supabase. */
const LLM_URL =
  import.meta.env.VITE_LLM_URL || `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/llm`

/** Details of a `rate_limited` failure: which limit, how long Gemini asked to wait, its text. */
export interface LimitInfo {
  reason?: LlmLimitReason
  retryAfter?: number
  detail?: string
}

export class LlmError extends Error {
  constructor(
    public code: LlmErrorCode | "network",
    message: string,
    public limit?: LimitInfo,
  ) {
    super(message)
  }
}

/** The limit details of a thrown error, if it is an LlmError that carries any. */
export function limitOf(e: unknown): LimitInfo | undefined {
  return e instanceof LlmError ? e.limit : undefined
}

export interface LlmResult<T> {
  data: T
  usage: LlmUsageInfo
}

export async function callLlm<T extends TaskName>(
  task: T,
  projectId: string | null,
  input: TaskInput<T>,
  outputLanguage: OutputLanguage,
  signal?: AbortSignal,
): Promise<LlmResult<TaskOutput<T>>> {
  const { data: session } = await supabase.auth.getSession()
  const token = session.session?.access_token
  if (!token) throw new LlmError("unauthorized", "Not signed in.")

  let res: Response
  try {
    res = await fetch(LLM_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        apikey: import.meta.env.VITE_SUPABASE_ANON_KEY ?? "",
      },
      body: JSON.stringify({ task, projectId, input, outputLanguage }),
      signal,
    })
  } catch (e) {
    if (signal?.aborted) throw e
    throw new LlmError("network", e instanceof Error ? e.message : String(e))
  }

  const body = (await res.json().catch(() => null)) as {
    data?: unknown
    usage?: LlmUsageInfo
    error?: LlmErrorBody
  } | null
  if (!res.ok || !body || body.error) {
    const err = body?.error
    throw new LlmError(
      err?.code ?? (res.status === 401 ? "unauthorized" : "provider_error"),
      err?.message ?? `HTTP ${res.status}`,
      err && (err.reason || err.retryAfter !== undefined || err.detail)
        ? { reason: err.reason, retryAfter: err.retryAfter, detail: err.detail }
        : undefined,
    )
  }
  const parsed = taskContracts[task].output.safeParse(body.data)
  if (!parsed.success) {
    throw new LlmError("invalid_model_output", "The response did not match the expected format.")
  }
  return { data: parsed.data as TaskOutput<T>, usage: body.usage! }
}
