/**
 * Debug Assistant helpers (SPEC 5.7) that need no AI: where the evidence quotes
 * sit in the pasted input, and the notes handed to Bug Report for a product bug.
 */
import { findQuote } from "@shared/quotes.ts"
import type { DebugAnalysis } from "@shared/tasks.ts"
import { highlightSegments, type Segment } from "@/lib/review"

export type DebugSource = "error" | "code" | "logs"
export interface DebugInput {
  code: string
  error: string
  logs: string
}

/** The pasted texts that contain evidence, each split into plain and highlighted parts. */
export function evidenceSources(
  input: DebugInput,
  evidence: string[],
): { source: DebugSource; segments: Segment[] }[] {
  const order: DebugSource[] = ["error", "code", "logs"]
  return order.flatMap((source) => {
    const text = input[source]
    const found = evidence.filter((q) => text && findQuote(text, q))
    if (found.length === 0) return []
    return [
      {
        source,
        segments: highlightSegments(
          text,
          found.map((quote) => ({ quote })),
        ),
      },
    ]
  })
}

const LABELS = {
  en: {
    diagnosis: "Diagnosis of a failing test",
    error: "Error",
    evidence: "Evidence",
    verify: "How to verify",
  },
  pl: {
    diagnosis: "Diagnoza nieudanego testu",
    error: "Błąd",
    evidence: "Dowody",
    verify: "Jak sprawdzić",
  },
} as const

/** Raw notes for Bug Report, built from a product_bug diagnosis. */
export function bugNotesFromDebug(
  input: DebugInput,
  result: DebugAnalysis,
  lang: "en" | "pl",
): string {
  const l = LABELS[lang]
  const errorHead = input.error.split("\n").slice(0, 5).join("\n")
  return [
    `${l.diagnosis}: ${result.explanation}`,
    `${l.error}:\n${errorHead}`,
    `${l.evidence}:\n${result.evidence.map((e) => `- ${e}`).join("\n")}`,
    `${l.verify}: ${result.howToVerify}`,
  ].join("\n\n")
}
