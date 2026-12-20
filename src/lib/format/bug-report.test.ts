import { describe, expect, it } from "vitest"
import { mockPolishedDraft } from "@/mocks/bug-reports"
import { bugReportToJiraMarkdown, bugReportToPlainText } from "./bug-report"

describe("bugReportToJiraMarkdown", () => {
  it("numbers steps with Jira list syntax and keeps sections in order", () => {
    const md = bugReportToJiraMarkdown(mockPolishedDraft)
    expect(md.startsWith(`h3. ${mockPolishedDraft.title}`)).toBe(true)
    expect(md).toContain("# Sign in as a Customer on STAGE.")
    expect(md.indexOf("*Expected result*")).toBeLessThan(md.indexOf("*Actual result*"))
    expect(md).toContain("*Severity:* Major | *Priority:* High")
  })

  it("omits the environment line when empty", () => {
    const md = bugReportToJiraMarkdown({ ...mockPolishedDraft, environment: "" })
    expect(md).not.toContain("*Environment:*")
  })
})

describe("bugReportToPlainText", () => {
  it("numbers steps from 1", () => {
    const txt = bugReportToPlainText(mockPolishedDraft)
    expect(txt).toContain("1. Sign in as a Customer on STAGE.")
    expect(txt).toContain("4. Change the quantity")
    expect(txt).toContain("Severity: Major, Priority: High")
  })
})

describe("Polish export", () => {
  it("uses Polish headings and values", () => {
    const md = bugReportToJiraMarkdown(mockPolishedDraft, "pl")
    expect(md).toContain("*Kroki do odtworzenia*")
    expect(md).toContain("*Ważność:* Poważny | *Priorytet:* Wysoki")
    expect(bugReportToPlainText(mockPolishedDraft, "pl")).toContain("Oczekiwany: ")
  })
})
