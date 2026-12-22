import { ProviderError } from "./provider.ts"

export interface BackoffOptions {
  /** Retries after the first attempt (SPEC 2.1 step 8: up to 2). */
  retries: number
  baseMs: number
  /** A server hint longer than this means the quota is gone for a while: stop and report it. */
  maxWaitMs: number
  sleep: (ms: number) => Promise<void>
}

/** 504 is our own per-call timeout (provider.ts). */
export const RETRYABLE = new Set([429, 503, 504])

/**
 * Retries `fn` on Gemini 429 / 503 and call timeouts with exponential backoff (base, 2×base, ...).
 * When Gemini says how long to wait, waits at least that long. Other errors pass through.
 */
export async function withBackoff<T>(fn: () => Promise<T>, opts: BackoffOptions): Promise<T> {
  for (let attempt = 0;; attempt++) {
    try {
      return await fn()
    } catch (e) {
      if (!(e instanceof ProviderError) || !RETRYABLE.has(e.status) || attempt >= opts.retries) {
        throw e
      }
      // A used-up daily quota will not come back within this request.
      if (e.quota === "daily") throw e
      const hinted = (e.retryAfter ?? 0) * 1000
      if (hinted > opts.maxWaitMs) throw e
      await opts.sleep(Math.max(opts.baseMs * 2 ** attempt, hinted))
    }
  }
}
