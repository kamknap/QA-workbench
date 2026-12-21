import type { ReactNode } from "react"
import { useI18n } from "@/app/providers/language"
import type { BugStatus, Priority, Severity, TestStatus, TestType } from "@/lib/schemas"
import { cn } from "@/lib/utils"

const sevClass: Record<Severity, string> = {
  critical: "text-sev-critical",
  major: "text-sev-major",
  minor: "text-sev-minor",
  trivial: "text-sev-trivial",
}

/** A coloured dot and a plain word: for facts about an item (severity, type). */
function Dot({ className, children }: { className: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] whitespace-nowrap text-foreground capitalize">
      <span className={cn("size-2 rounded-full bg-current", className)} aria-hidden />
      {children}
    </span>
  )
}

/** A tinted pill: only for the status, the one thing that changes over time. */
const pill =
  "inline-flex items-center rounded-full px-2.5 py-0.5 text-[13px] font-medium whitespace-nowrap"

export function SeverityBadge({ value }: { value: Severity }) {
  const { t } = useI18n()
  return <Dot className={sevClass[value]}>{t(`severity.${value}`)}</Dot>
}

const prioArrow: Record<Priority, string> = {
  highest: "↑↑",
  high: "↑",
  medium: "=",
  low: "↓",
  lowest: "↓↓",
}

export function PriorityBadge({ value }: { value: Priority }) {
  const { t } = useI18n()
  return (
    <span
      className={
        "inline-flex items-center text-[13px] whitespace-nowrap capitalize text-foreground"
      }
    >
      <span className="mr-1.5 font-mono text-muted-foreground" aria-hidden>
        {prioArrow[value]}
      </span>
      {t(`priority.${value}`)}
    </span>
  )
}

const typeClass: Record<TestType, string> = {
  positive: "text-ok",
  negative: "text-sev-critical",
  boundary: "text-sev-minor",
}

export function TypeBadge({ value }: { value: TestType }) {
  const { t } = useI18n()
  return <Dot className={typeClass[value]}>{t(`type.${value}`)}</Dot>
}

export function StatusBadge({ value }: { value: TestStatus }) {
  const { t } = useI18n()
  return (
    <span
      className={cn(
        pill,
        "capitalize",
        value === "approved" ? "bg-tint text-primary" : "bg-secondary text-muted-foreground",
      )}
    >
      {t(`status.${value}`)}
    </span>
  )
}

const bugStatusClass: Record<BugStatus, string> = {
  new: "bg-secondary text-foreground",
  in_progress: "bg-tint text-primary",
  ready_for_retest: "bg-sev-major/12 text-sev-major",
  closed: "bg-ok/12 text-ok",
  reopened: "bg-sev-critical/12 text-sev-critical",
  rejected: "bg-secondary text-muted-foreground line-through decoration-1",
}

export function BugStatusBadge({ value }: { value: BugStatus }) {
  const { t } = useI18n()
  return (
    <span className={cn(pill, bugStatusClass[value])} data-testid="bug-status">
      {t(`bugStatus.${value}`)}
    </span>
  )
}

export function KeyChip({ children }: { children: React.ReactNode }) {
  return (
    <span className="shrink-0 font-mono text-[13px] whitespace-nowrap font-medium text-muted-foreground">
      {children}
    </span>
  )
}
