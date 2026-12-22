import { describe, expect, it } from "vitest"
import {
  appendCriteria,
  criterionText,
  findQuote,
  highlightSegments,
  latestScores,
  questionsText,
  requirementFromText,
  requirementText,
} from "./review"

const c = { given: "the cart has an item", when: "the user pays", then: "the order is placed" }

describe("findQuote", () => {
  const text = "As a customer I want to pay  quickly,\nso that “checkout” is fast."

  it("ignores whitespace, case and quote characters", () => {
    const r = findQuote(text, 'PAY QUICKLY, so that "checkout"')!
    expect(text.slice(r.start, r.end)).toBe("pay  quickly,\nso that “checkout”")
  })

  it("ignores wrapping quotes and a trailing period from the model", () => {
    const r = findQuote(text, '"is fast."')!
    expect(text.slice(r.start, r.end)).toBe("is fast")
  })

  it("returns null for missing or empty quotes", () => {
    expect(findQuote(text, "pay slowly")).toBeNull()
    expect(findQuote(text, "  ")).toBeNull()
  })
})

describe("texts", () => {
  it("joins title and body of a saved requirement", () => {
    expect(requirementText({ title: "Pay", body: " Fast. " })).toBe("Pay\n\nFast.")
    expect(requirementText({ title: "Pay", body: "" })).toBe("Pay")
  })

  it("numbers the client questions", () => {
    const issues = [
      {
        type: "ambiguity" as const,
        quote: "",
        explanation: "e",
        questionForClient: "What is fast?",
      },
      {
        type: "untestable" as const,
        quote: "",
        explanation: "e",
        questionForClient: "How to measure?",
      },
    ]
    expect(questionsText(issues)).toBe("1. What is fast?\n2. How to measure?")
  })

  it("writes criteria in the output language", () => {
    expect(criterionText(c)).toBe(
      "Given the cart has an item, when the user pays, then the order is placed",
    )
    expect(criterionText(c, "pl")).toBe(
      "Zakładając the cart has an item, kiedy the user pays, wtedy the order is placed",
    )
  })

  it("appends criteria under a heading", () => {
    expect(appendCriteria("Body.\n", [c])).toBe(
      "Body.\n\nAcceptance criteria:\n- Given the cart has an item, when the user pays, then the order is placed",
    )
    expect(appendCriteria("", [c], "pl").startsWith("Kryteria akceptacji:\n- Zakładając")).toBe(
      true,
    )
    expect(appendCriteria("Body", [])).toBe("Body")
  })

  it("makes a requirement from pasted text", () => {
    expect(requirementFromText("Pay fast\nAs a customer…", [])).toEqual({
      title: "Pay fast",
      body: "As a customer…",
    })
    const long = requirementFromText("x".repeat(250), [c])
    expect(long.title).toHaveLength(200)
    expect(long.body.startsWith("x".repeat(250))).toBe(true)
    expect(long.body).toContain("Acceptance criteria:")
  })
})

describe("highlightSegments", () => {
  it("splits the text around found quotes and skips overlaps", () => {
    const segs = highlightSegments("Pay quickly so that checkout is fast", [
      { quote: "checkout is fast" },
      { quote: "" },
      { quote: "pay quickly" },
      { quote: "quickly so" },
      { quote: "not there" },
    ])
    expect(segs).toEqual([
      { text: "Pay quickly", issue: 2 },
      { text: " so that ", issue: null },
      { text: "checkout is fast", issue: 0 },
    ])
  })
})

describe("latestScores", () => {
  it("keeps the newest score per requirement", () => {
    const m = latestScores([
      { requirementId: "a", score: 2, createdAt: "2026-12-21T10:00:00Z" },
      { requirementId: "a", score: 4, createdAt: "2026-12-22T10:00:00Z" },
      { requirementId: "b", score: 1, createdAt: "2026-12-20T10:00:00Z" },
    ])
    expect([...m]).toEqual([
      ["a", 4],
      ["b", 1],
    ])
  })
})
