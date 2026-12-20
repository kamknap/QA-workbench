import type { Requirement, RequirementTestLink, TestCase } from "@/lib/schemas"

export interface CoverageRow {
  requirement: Requirement
  linkedTestCaseIds: Set<string>
  count: number
}

export interface CoverageFilter {
  technique?: TestCase["technique"] | "all"
  type?: TestCase["type"] | "all"
  status?: TestCase["status"] | "all"
}

export function filterTestCases(tcs: TestCase[], f: CoverageFilter): TestCase[] {
  return tcs.filter(
    (tc) =>
      (!f.technique || f.technique === "all" || tc.technique === f.technique) &&
      (!f.type || f.type === "all" || tc.type === f.type) &&
      (!f.status || f.status === "all" || tc.status === f.status),
  )
}

/** Per-requirement coverage over the given (already filtered) test cases. */
export function buildCoverage(
  requirements: Requirement[],
  testCases: TestCase[],
  links: RequirementTestLink[],
): CoverageRow[] {
  const visible = new Set(testCases.map((t) => t.id))
  return requirements.map((requirement) => {
    const linkedTestCaseIds = new Set(
      links
        .filter((l) => l.requirementId === requirement.id && visible.has(l.testCaseId))
        .map((l) => l.testCaseId),
    )
    return { requirement, linkedTestCaseIds, count: linkedTestCaseIds.size }
  })
}

export function toggleLink(
  links: RequirementTestLink[],
  requirementId: string,
  testCaseId: string,
): RequirementTestLink[] {
  const exists = links.some((l) => l.requirementId === requirementId && l.testCaseId === testCaseId)
  return exists
    ? links.filter((l) => !(l.requirementId === requirementId && l.testCaseId === testCaseId))
    : [...links, { requirementId, testCaseId }]
}
