/**
 * Provider abstraction (SPEC 2.2). Tasks never talk to a model directly; a later
 * OpenAI-compatible or Anthropic provider only has to implement LLMProvider.
 */
import { GoogleGenAI } from "@google/genai"

export type Part = { text: string } | { image: { mimeType: string; base64: string } }

export interface GenerateRequest {
  system: string
  parts: Part[]
  /** JSON Schema of the expected output. */
  schema: Record<string, unknown>
  /** Which task and language this is for; real providers ignore it, the mock picks a fixture. */
  meta: { task: string; outputLanguage: "en" | "pl" }
  signal?: AbortSignal
}

export interface GenerateResult {
  json: unknown
  usage: { inputTokens: number; outputTokens: number }
}

export interface LLMProvider {
  readonly model: string
  readonly mock: boolean
  generate(req: GenerateRequest): Promise<GenerateResult>
}

/** A provider failure with the HTTP status it came with (429, 503 and our 504 timeout are retried). */
export class ProviderError extends Error {
  constructor(
    message: string,
    public status: number,
    public retryAfter?: number,
    /** Which Gemini quota a 429 hit, when its QuotaFailure details name one. */
    public quota?: QuotaScope,
  ) {
    super(message)
  }
}

export type QuotaScope = "minute" | "daily"

/** Output that is not JSON at all; handled like output that fails the schema. */
export class UnparseableOutputError extends Error {}

export class GeminiProvider implements LLMProvider {
  readonly mock = false
  private ai: GoogleGenAI

  constructor(
    apiKey: string,
    readonly model: string,
    /** Give up on one call after this long; the handler then retries or uses the fallback. */
    private timeoutMs = 25_000,
  ) {
    // Retries are ours (retry.ts), so the SDK makes exactly one attempt.
    this.ai = new GoogleGenAI({ apiKey, httpOptions: { retryOptions: { attempts: 1 } } })
  }

  async generate(req: GenerateRequest): Promise<GenerateResult> {
    const timeout = AbortSignal.timeout(this.timeoutMs)
    const signal = req.signal ? AbortSignal.any([req.signal, timeout]) : timeout
    let res
    try {
      res = await this.ai.models.generateContent({
        model: this.model,
        contents: [
          {
            role: "user",
            parts: req.parts.map((p) =>
              "text" in p
                ? { text: p.text }
                : { inlineData: { mimeType: p.image.mimeType, data: p.image.base64 } }
            ),
          },
        ],
        config: {
          systemInstruction: req.system,
          responseMimeType: "application/json",
          responseJsonSchema: req.schema,
          abortSignal: signal,
        },
      })
    } catch (e) {
      if (timeout.aborted && !req.signal?.aborted) {
        throw new ProviderError(
          `${this.model} did not answer within ${this.timeoutMs / 1000} s.`,
          504,
        )
      }
      const status = typeof (e as { status?: unknown }).status === "number"
        ? (e as { status: number }).status
        : 502
      throw new ProviderError(
        readableError(e),
        status,
        retryAfterFrom(e),
        status === 429 ? quotaScopeFrom(e) : undefined,
      )
    }
    const text = res.text ?? ""
    let json: unknown
    try {
      json = JSON.parse(text)
    } catch {
      throw new UnparseableOutputError(`Model returned non-JSON output (${text.length} chars)`)
    }
    return {
      json,
      usage: {
        inputTokens: res.usageMetadata?.promptTokenCount ?? 0,
        outputTokens: res.usageMetadata?.candidatesTokenCount ?? 0,
      },
    }
  }
}

/**
 * The SDK's error message is often the raw JSON body ({"error":{"code":400,
 * "message":"…","status":"INVALID_ARGUMENT"}}); keep only its message.
 */
export function readableError(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e)
  const start = raw.indexOf("{")
  if (start >= 0) {
    try {
      const body = JSON.parse(raw.slice(start)) as { error?: { message?: unknown } }
      if (typeof body.error?.message === "string") return body.error.message
    } catch {
      // not JSON: fall through
    }
  }
  return raw
}

/** Gemini puts the retry delay in RetryInfo ("retryDelay": "31s") inside the error message. */
export function retryAfterFrom(e: unknown): number | undefined {
  const m = /"retryDelay":\s*"(\d+(?:\.\d+)?)s"/.exec(e instanceof Error ? e.message : String(e))
  return m ? Math.ceil(Number(m[1])) : undefined
}

/**
 * Gemini's 429 body lists QuotaFailure violations whose quotaId names the window,
 * e.g. "GenerateRequestsPerDayPerProjectPerModel-FreeTier". Some 429s carry none.
 */
export function quotaScopeFrom(e: unknown): QuotaScope | undefined {
  const raw = e instanceof Error ? e.message : String(e)
  if (/PerDay/i.test(raw)) return "daily"
  if (/PerMinute/i.test(raw)) return "minute"
  return undefined
}
