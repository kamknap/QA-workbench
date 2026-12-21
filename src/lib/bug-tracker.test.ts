import { describe, expect, it } from "vitest"
import { mockBugReports } from "@/mocks/bug-reports"
import { countByStatus, DEFAULT_BUG_FILTER, filterBugs } from "./bug-tracker"
import { nextBugKey } from "./requirement-key"
import type { BugReport } from "./schemas"

const base: BugReport = mockBugReports[0]!

const bug = (key: string, over: Partial<BugReport> = {}): BugReport => ({
  ...base,
  id: key,
  key,
  ...over,
})

describe("filterBugs", () => {
  const bugs = [
    bug("BUG-2", { status: "closed", title: "Login fails" }),
    bug("BUG-10", { status: "new", severity: "critical" }),
    bug("BUG-3", { status: "rejected" }),
    bug("BUG-1", { status: "reopened", priority: "low", title: "Cart total wrong" }),
  ]

  it("shows active bugs by default, highest key first", () => {
    expect(filterBugs(bugs, DEFAULT_BUG_FILTER).map((b) => b.key)).toEqual(["BUG-10", "BUG-1"])
  })

  it("filters by one status, severity and priority", () => {
    const all = { ...DEFAULT_BUG_FILTER, status: "all" as const }
    expect(filterBugs(bugs, { ...all, status: "closed" }).map((b) => b.key)).toEqual(["BUG-2"])
    expect(filterBugs(bugs, { ...all, severity: "critical" }).map((b) => b.key)).toEqual(["BUG-10"])
    expect(filterBugs(bugs, { ...all, priority: "low" }).map((b) => b.key)).toEqual(["BUG-1"])
  })

  it("searches key and title, case-insensitive", () => {
    const all = { ...DEFAULT_BUG_FILTER, status: "all" as const }
    expect(filterBugs(bugs, { ...all, query: "bug-3" }).map((b) => b.key)).toEqual(["BUG-3"])
    expect(filterBugs(bugs, { ...all, query: " CART " }).map((b) => b.key)).toEqual(["BUG-1"])
  })
})

describe("countByStatus", () => {
  it("counts every status, including empty ones", () => {
    const counts = countByStatus([bug("BUG-1"), bug("BUG-2", { status: "closed" })])
    expect(counts.new).toBe(1)
    expect(counts.closed).toBe(1)
    expect(counts.ready_for_retest).toBe(0)
  })
})

describe("nextBugKey", () => {
  it("continues after the highest BUG number", () => {
    expect(nextBugKey([])).toBe("BUG-1")
    expect(nextBugKey(["BUG-2", "BUG-11", "bug-3"])).toBe("BUG-12")
  })
})
