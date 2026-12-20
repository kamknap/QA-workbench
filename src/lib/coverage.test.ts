import { describe, expect, it } from "vitest"
import { mockLinks, mockRequirements } from "@/mocks/requirements"
import { mockTestCases } from "@/mocks/test-cases"
import { buildCoverage, filterTestCases, toggleLink } from "./coverage"

describe("buildCoverage", () => {
  it("counts linked test cases per requirement and finds uncovered ones", () => {
    const rows = buildCoverage(mockRequirements, mockTestCases, mockLinks)
    expect(rows.map((r) => r.count)).toEqual([2, 3, 2, 1, 0])
    expect(rows.filter((r) => r.count === 0).map((r) => r.requirement.key)).toEqual(["REQ-5"])
  })

  it("ignores links to test cases hidden by a filter", () => {
    const approved = filterTestCases(mockTestCases, { status: "approved" })
    const rows = buildCoverage(mockRequirements, approved, mockLinks)
    expect(rows.map((r) => r.count)).toEqual([2, 1, 2, 0, 0])
  })
})

describe("toggleLink", () => {
  it("adds a missing link and removes an existing one", () => {
    const added = toggleLink([], "r-5", "tc-1")
    expect(added).toEqual([{ requirementId: "r-5", testCaseId: "tc-1" }])
    expect(toggleLink(added, "r-5", "tc-1")).toEqual([])
  })
})
