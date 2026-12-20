import { describe, expect, it } from "vitest"
import { mockGeneratedScenarios } from "@/mocks/test-cases"
import { testCasesToJiraMarkdown } from "./test-cases"

describe("testCasesToJiraMarkdown", () => {
  it("renders one section per case with a numbered steps table", () => {
    const md = testCasesToJiraMarkdown(mockGeneratedScenarios.slice(0, 2))
    expect(md).toContain("h3. TC-009: Quantity 0 is rejected")
    expect(md).toContain("||#||Action||Data||Expected||")
    expect(md).toContain("|2|Set quantity|0|")
    expect(md.match(/^h3\./gm)).toHaveLength(2)
  })

  it("escapes table separators in cell text", () => {
    const tc = {
      ...mockGeneratedScenarios[0]!,
      steps: [{ action: "a | b", data: "", expected: "ok" }],
    }
    expect(testCasesToJiraMarkdown([tc])).toContain("|1|a \\| b| |ok|")
  })
})

describe("testCasesToJiraMarkdown in Polish", () => {
  it("translates the table header and metadata", () => {
    const md = testCasesToJiraMarkdown(mockGeneratedScenarios.slice(0, 1), "pl")
    expect(md).toContain("||#||Akcja||Dane||Oczekiwany||")
    expect(md).toContain("*Technika:* ")
  })
})
