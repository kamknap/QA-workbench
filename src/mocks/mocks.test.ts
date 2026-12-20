import { describe, expect, it } from "vitest"
import { z } from "zod"
import {
  bugReportDraftSchema,
  bugReportSchema,
  projectSchema,
  requirementSchema,
  testCaseSchema,
} from "@/lib/schemas"
import { mockBugReports, mockPolishedDraft, mockPolishedDraftPl } from "./bug-reports"
import { mockProjects } from "./projects"
import { mockRequirements } from "./requirements"
import { mockGeneratedScenarios, mockTestCases } from "./test-cases"

describe("mock data matches the domain schemas", () => {
  it.each([
    ["projects", z.array(projectSchema), mockProjects],
    ["bug reports", z.array(bugReportSchema), mockBugReports],
    ["polished draft", bugReportDraftSchema, mockPolishedDraft],
    ["polished draft (pl)", bugReportDraftSchema, mockPolishedDraftPl],
    ["requirements", z.array(requirementSchema), mockRequirements],
    ["test cases", z.array(testCaseSchema), [...mockTestCases, ...mockGeneratedScenarios]],
  ])("%s", (_name, schema, data) => {
    expect(() => schema.parse(data)).not.toThrow()
  })

  it("polished draft follows SPEC 5.1: expected differs from actual", () => {
    expect(mockPolishedDraft.expected).not.toBe(mockPolishedDraft.actual)
  })
})
