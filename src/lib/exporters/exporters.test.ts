import { describe, expect, it } from "vitest"
import type { TestCase } from "@/lib/schemas"
import {
  csvField,
  exportFileName,
  testCasesToCsv,
  testCasesToGherkin,
  testCasesToMarkdown,
} from "./index"

const tc = (key: string, over: Partial<TestCase> = {}): TestCase => ({
  id: key,
  projectId: "p",
  key,
  title: `Case ${key}`,
  preconditions: "",
  steps: [{ action: "Open the cart", data: "", expected: "Cart is shown" }],
  type: "positive",
  technique: "other",
  priority: "medium",
  tags: [],
  status: "draft",
  generated: false,
  requirementKeys: [],
  rationale: "",
  ...over,
})

const bva = (key: string, data: string, expected: string) =>
  tc(key, {
    technique: "boundary_value_analysis",
    type: "boundary",
    preconditions: "The product page is open",
    requirementKeys: ["REQ-2"],
    steps: [
      { action: "Set the quantity", data, expected: "The field shows the value" },
      { action: "Click Add to cart", data: "", expected },
    ],
  })

describe("csv", () => {
  it("quotes fields with commas, quotes and line breaks", () => {
    expect(csvField("plain")).toBe("plain")
    expect(csvField('say "hi", ok')).toBe('"say ""hi"", ok"')
    expect(csvField("a\nb")).toBe('"a\nb"')
  })

  it("writes a BOM, a header and one row per step with the case fields repeated", () => {
    const csv = testCasesToCsv([
      tc("TC-001", {
        requirementKeys: ["REQ-1", "REQ-2"],
        tags: ["cart", "smoke"],
        steps: [
          { action: "Apply code", data: "SAVE10", expected: "Discount, shown" },
          { action: "Pay", data: "", expected: "Order placed" },
        ],
      }),
    ])
    expect(csv.startsWith("\uFEFFKey,Title,Requirements,Type,")).toBe(true)
    const lines = csv.slice(1).trimEnd().split("\r\n")
    expect(lines).toHaveLength(3)
    expect(lines[1]).toBe(
      'TC-001,Case TC-001,"REQ-1, REQ-2",Positive,Other,Medium,Draft,"cart, smoke",,1,Apply code,SAVE10,"Discount, shown"',
    )
    expect(lines[2]).toMatch(/^TC-001,Case TC-001,.*,2,Pay,,Order placed$/)
  })

  it("uses Polish headers and labels for Polish output", () => {
    const csv = testCasesToCsv([tc("TC-001", { status: "approved" })], "pl")
    expect(csv).toContain("Klucz,Tytuł,Wymagania")
    expect(csv).toContain("Pozytywny,Inna,Średni,Zatwierdzony")
  })
})

describe("markdown", () => {
  it("writes a section with metadata and an escaped steps table per case", () => {
    const md = testCasesToMarkdown([
      tc("TC-001", { tags: ["cart"], steps: [{ action: "Type a|b", data: "", expected: "Ok" }] }),
    ])
    expect(md).toContain("# Test cases\n\n## TC-001: Case TC-001")
    expect(md).toContain("- **Tags:** cart")
    expect(md).toContain("| 1 | Type a\\|b |   | Ok |")
  })
})

describe("gherkin", () => {
  const reqs = [
    { key: "REQ-2", title: "Cart quantity" },
    { key: "REQ-10", title: "Checkout" },
  ]

  it("writes a Feature per requirement, sorted, with unlinked cases last", () => {
    const text = testCasesToGherkin(
      [
        tc("TC-003"),
        tc("TC-002", { requirementKeys: ["REQ-10"] }),
        tc("TC-001", { requirementKeys: ["REQ-10", "REQ-2"], tags: ["smoke test"] }),
      ],
      reqs,
    )
    const features = text.split("\n").filter((l) => l.startsWith("Feature:"))
    expect(features).toEqual([
      "Feature: REQ-2: Cart quantity",
      "Feature: REQ-10: Checkout",
      "Feature: Test cases without a requirement",
    ])
    // A case with two requirements goes under the first and carries both tags.
    expect(text).toContain("  @TC-001 @REQ-2 @REQ-10 @smoke-test\n  Scenario: TC-001 Case TC-001")
    expect(text).toContain("    When Open the cart\n    Then Cart is shown")
  })

  it("puts data in quotes and preconditions in Given", () => {
    const text = testCasesToGherkin(
      [
        tc("TC-001", {
          preconditions: "Signed in",
          steps: [{ action: "Search", data: "shoes", expected: "Results" }],
        }),
      ],
      [],
    )
    expect(text).toContain('    Given Signed in\n    When Search "shoes"\n    Then Results')
  })

  it("turns boundary cases with the same actions into a Scenario Outline", () => {
    const text = testCasesToGherkin(
      [
        bva("TC-001", "0", "An error is shown"),
        bva("TC-002", "1", "The product is added"),
        bva("TC-003", "11", "An error is shown"),
      ],
      reqs,
    )
    expect(text).toContain("  Scenario Outline: Boundary value analysis: Set the quantity")
    expect(text).toContain(
      '    When Set the quantity "<data_1>"\n    Then The field shows the value',
    )
    expect(text).toContain("    Then <expected_2>")
    expect(text).toContain("    Examples:")
    expect(text).toContain("      | key    | title       | data_1 | expected_2           |")
    expect(text).toContain("      | TC-002 | Case TC-002 | 1      | The product is added |")
    expect(text).not.toContain("Scenario: TC-00")
  })

  it("keeps a single boundary case and other techniques as plain scenarios", () => {
    const text = testCasesToGherkin(
      [
        bva("TC-001", "0", "Error"),
        { ...bva("TC-002", "1", "Added"), technique: "error_guessing" },
      ],
      reqs,
    )
    expect(text).not.toContain("Scenario Outline")
    expect(text.match(/Scenario: /g)).toHaveLength(2)
  })

  it("uses the Polish Gherkin keywords with a language header", () => {
    const text = testCasesToGherkin(
      [
        tc("TC-001", { preconditions: "Koszyk jest pusty" }),
        bva("TC-002", "0", "Błąd"),
        bva("TC-003", "1", "Dodano"),
      ],
      reqs,
      "pl",
    )
    expect(text.startsWith("# language: pl\n\nFunkcja: REQ-2: Cart quantity")).toBe(true)
    expect(text).toContain("Szablon scenariusza: Analiza wartości brzegowych")
    expect(text).toContain("    Przykłady:")
    expect(text).toContain("Funkcja: Przypadki testowe bez wymagania")
    expect(text).toContain(
      "    Zakładając Koszyk jest pusty\n    Kiedy Open the cart\n    Wtedy Cart is shown",
    )
  })

  it("escapes pipes in example cells", () => {
    const text = testCasesToGherkin([bva("TC-001", "a|b", "x"), bva("TC-002", "c", "y")], reqs)
    expect(text).toContain("a\\|b")
  })
})

describe("exportFileName", () => {
  it("slugs the project name and adds the local date", () => {
    expect(exportFileName("ShopFlow 2.0", "csv", new Date(2026, 11, 21, 23, 30))).toBe(
      "shopflow-2-0-test-cases-2026-12-21.csv",
    )
    expect(exportFileName("Łódź Żółw", "feature", new Date(2026, 0, 5))).toBe(
      "lodz-zolw-test-cases-2026-01-05.feature",
    )
    expect(exportFileName("!!!", "md", new Date(2026, 0, 5))).toBe(
      "project-test-cases-2026-01-05.md",
    )
  })
})
