/**
 * Per-user safety limits for the llm function (SPEC 2.1 step 10). Shared by the
 * function (enforcement) and the client (shown in Settings).
 * Windows are rolling: the last 60 seconds and the last 24 hours.
 */
export const LLM_LIMITS = {
  perMinute: 10,
  perDay: 200,
} as const

export const MINUTE_MS = 60_000
export const DAY_MS = 24 * 60 * 60_000
