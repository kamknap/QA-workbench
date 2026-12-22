import { describe, expect, it } from "vitest"
import { regressionChecklist, regressionCsv, untestedStory } from "@/lib/regression"

const result = {
  selected: [
    { testCaseKey: "TC-001", risk: "high" as const, rationale: "Linked.", linked: true },
    { testCaseKey: "TC-004", risk: "medium" as const, rationale: "Uses the total, again" },
  ],
  areas: [{ area: "Checkout", risk: "high" as const, rationale: "Total changed." }],
  untestedAreas: [{ area: "Refunds", suggestion: "Refund the new total." }],
}
const titles = new Map([["TC-004", "Discount lowers the total"]])

describe("regression exports", () => {
  it("writes a Markdown checklist", () => {
    expect(regressionChecklist(result, titles, "New total rule\nmore", "pl")).toBe(
      [
        "# Checklista regresji",
        "",
        "Zmiana: New total rule",
        "",
        "## Przypadki do ponownego uruchomienia",
        "",
        "- [ ] TC-001 (wysokie, powiązane wymaganie): Linked.",
        "- [ ] TC-004 Discount lowers the total (średnie): Uses the total, again",
        "",
        "## Obszary do ponownego sprawdzenia",
        "",
        "- Checkout (wysokie): Total changed.",
        "",
        "## Bez pokrycia przypadkami testowymi",
        "",
        "- Refunds: Refund the new total.",
        "",
      ].join("\n"),
    )
  })

  it("writes CSV and scenario text", () => {
    expect(regressionCsv(result, titles)).toBe(
      "\uFEFFkey,title,risk,linked_requirement,rationale\r\n" +
        "TC-001,,high,yes,Linked.\r\n" +
        'TC-004,Discount lowers the total,medium,no,"Uses the total, again"\r\n',
    )
    expect(untestedStory(result.untestedAreas[0]!)).toBe(
      "Area not covered by test cases: Refunds\nWhat to test: Refund the new total.",
    )
  })
})
