import { describe, expect, it } from "vitest"
import type { DebugAnalysis } from "@shared/tasks.ts"
import { bugNotesFromDebug, evidenceSources } from "./debug"

const input = {
  code: 'page.get_by_role("button", name="Apply").click()',
  error: "AssertionError: expected total 90.00\nActual: 100.00",
  logs: "",
}
const result: DebugAnalysis = {
  category: "product_bug",
  confidence: 0.9,
  explanation: "The discount is not applied.",
  evidence: ["expected total 90.00", 'name="Apply"', "not anywhere"],
  fixKind: "steps",
  fix: "1. Report it.",
  howToVerify: "Apply SAVE10 manually.",
  prevention: "Cover totals with an API test.",
}

describe("evidenceSources", () => {
  it("highlights each quote in the text that contains it, error first, skipping empty sources", () => {
    const out = evidenceSources(input, result.evidence)
    expect(out.map((s) => s.source)).toEqual(["error", "code"])
    expect(out[0]!.segments).toEqual([
      { text: "AssertionError: ", issue: null },
      { text: "expected total 90.00", issue: 0 },
      { text: "\nActual: 100.00", issue: null },
    ])
    expect(out[1]!.segments.filter((s) => s.issue !== null).map((s) => s.text)).toEqual([
      'name="Apply"',
    ])
  })
})

describe("bugNotesFromDebug", () => {
  it("writes notes in the analysis language with the error head and evidence", () => {
    const pl = bugNotesFromDebug(input, result, "pl")
    expect(pl).toContain("Diagnoza nieudanego testu: The discount is not applied.")
    expect(pl).toContain("Błąd:\nAssertionError: expected total 90.00\nActual: 100.00")
    expect(pl).toContain("- expected total 90.00")
    expect(bugNotesFromDebug(input, result, "en")).toContain("How to verify: Apply SAVE10")
  })

  it("keeps only the first five lines of a long stack trace", () => {
    const long = { ...input, error: Array.from({ length: 30 }, (_, i) => `line ${i}`).join("\n") }
    const notes = bugNotesFromDebug(long, result, "en")
    expect(notes).toContain("line 4")
    expect(notes).not.toContain("line 5")
  })
})
