/**
 * Browser client of the llm Edge Function. Sends only { task, projectId, input,
 * outputLanguage }; prompts live server-side. The output is validated again here
 * with the same Zod schema before anything renders it.
 */
import {
  type LlmErrorCode,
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

export class LlmError extends Error {
  constructor(
    public code: LlmErrorCode | "network",
    message: string,
    public retryAfter?: number,
  ) {
    super(message)
  }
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
    error?: { code: LlmErrorCode; message: string; retryAfter?: number }
  } | null
  if (!res.ok || !body || body.error) {
    const err = body?.error
    throw new LlmError(
      err?.code ?? (res.status === 401 ? "unauthorized" : "provider_error"),
      err?.message ?? `HTTP ${res.status}`,
      err?.retryAfter,
    )
  }
  const parsed = taskContracts[task].output.safeParse(body.data)
  if (!parsed.success) {
    throw new LlmError("invalid_model_output", "The response did not match the expected format.")
  }
  return { data: parsed.data as TaskOutput<T>, usage: body.usage! }
}
