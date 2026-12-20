import type { LlmUsage } from "@/lib/schemas"

export const mockUsageToday: LlmUsage[] = [
  {
    task: "system.ping",
    status: "ok",
    inputTokens: 12,
    outputTokens: 4,
    durationMs: 410,
    createdAt: "2026-12-20T08:01:00Z",
  },
  {
    task: "bug_report.polish",
    status: "ok",
    inputTokens: 1840,
    outputTokens: 420,
    durationMs: 3200,
    createdAt: "2026-12-20T08:15:00Z",
  },
  {
    task: "bug_report.polish",
    status: "ok",
    inputTokens: 2110,
    outputTokens: 390,
    durationMs: 2950,
    createdAt: "2026-12-20T09:42:00Z",
  },
  {
    task: "scenarios.generate",
    status: "rate_limited",
    inputTokens: 0,
    outputTokens: 0,
    durationMs: 120,
    createdAt: "2026-12-20T10:03:00Z",
  },
  {
    task: "scenarios.generate",
    status: "ok",
    inputTokens: 2630,
    outputTokens: 1980,
    durationMs: 7400,
    createdAt: "2026-12-20T10:05:00Z",
  },
]

export const mockLimits = { perMinute: 10, perDay: 200 }
