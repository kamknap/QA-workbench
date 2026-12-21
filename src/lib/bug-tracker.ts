import type { BugReport, BugStatus, Priority, Severity } from "@/lib/schemas"

/** Statuses that end a bug's life; "active" means any other. */
export const DONE_STATUSES: readonly BugStatus[] = ["closed", "rejected"]

export interface BugFilter {
  /** "all", "active" (not closed or rejected) or one status. */
  status: "all" | "active" | BugStatus
  severity: "all" | Severity
  priority: "all" | Priority
  query: string
}

export const DEFAULT_BUG_FILTER: BugFilter = {
  status: "active",
  severity: "all",
  priority: "all",
  query: "",
}

const keyNumber = (key: string) => Number(/^BUG-(\d+)$/i.exec(key)?.[1] ?? 0)

/** Bugs matching every filter, highest key (newest) first. Search matches key or title. */
export function filterBugs(bugs: BugReport[], f: BugFilter): BugReport[] {
  const q = f.query.trim().toLowerCase()
  return bugs
    .filter((b) =>
      f.status === "all"
        ? true
        : f.status === "active"
          ? !DONE_STATUSES.includes(b.status)
          : b.status === f.status,
    )
    .filter((b) => f.severity === "all" || b.severity === f.severity)
    .filter((b) => f.priority === "all" || b.priority === f.priority)
    .filter((b) => !q || b.key.toLowerCase().includes(q) || b.title.toLowerCase().includes(q))
    .sort((a, b) => keyNumber(b.key) - keyNumber(a.key))
}

/** Number of bugs per status, every status present (zero when none). */
export function countByStatus(bugs: BugReport[]): Record<BugStatus, number> {
  const counts: Record<BugStatus, number> = {
    new: 0,
    in_progress: 0,
    ready_for_retest: 0,
    closed: 0,
    reopened: 0,
    rejected: 0,
  }
  for (const b of bugs) counts[b.status]++
  return counts
}
