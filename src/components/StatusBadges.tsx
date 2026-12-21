import { useI18n } from "@/app/providers/language"
import type { BugStatus, Priority, Severity, TestStatus, TestType } from "@/lib/schemas"
import { cn } from "@/lib/utils"

const sevClass: Record<Severity, string> = {
  critical: "text-sev-critical border-sev-critical/35 bg-sev-critical/10",
  major: "text-sev-major border-sev-major/35 bg-sev-major/10",
  minor: "text-sev-minor border-sev-minor/35 bg-sev-minor/10",
  trivial: "text-sev-trivial border-sev-trivial/35 bg-sev-trivial/10",
}

const chip =
  "inline-flex items-center rounded-md border px-1.5 py-px text-[11px] font-medium capitalize whitespace-nowrap"

export function SeverityBadge({ value }: { value: Severity }) {
  const { t } = useI18n()
  return <span className={cn(chip, sevClass[value])}>{t(`severity.${value}`)}</span>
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
    <span className={cn(chip, "border-border text-muted-foreground")}>
      <span className="mr-1 font-mono" aria-hidden>
        {prioArrow[value]}
      </span>
      {t(`priority.${value}`)}
    </span>
  )
}

const typeClass: Record<TestType, string> = {
  positive: "text-ok border-ok/35 bg-ok/10",
  negative: "text-sev-critical border-sev-critical/35 bg-sev-critical/10",
  boundary: "text-sev-minor border-sev-minor/35 bg-sev-minor/10",
}

export function TypeBadge({ value }: { value: TestType }) {
  const { t } = useI18n()
  return <span className={cn(chip, typeClass[value])}>{t(`type.${value}`)}</span>
}

export function StatusBadge({ value }: { value: TestStatus }) {
  const { t } = useI18n()
  return (
    <span
      className={cn(
        chip,
        value === "approved"
          ? "border-primary/35 bg-primary/10 text-primary"
          : "border-border text-muted-foreground",
      )}
    >
      {t(`status.${value}`)}
    </span>
  )
}

const bugStatusClass: Record<BugStatus, string> = {
  new: "border-foreground/25 bg-muted text-foreground",
  in_progress: "border-primary/35 bg-primary/10 text-primary",
  ready_for_retest: "border-warn/45 bg-warn/15 text-foreground",
  closed: "border-ok/35 bg-ok/10 text-ok",
  reopened: "border-sev-critical/35 bg-sev-critical/10 text-sev-critical",
  rejected: "border-border text-muted-foreground line-through decoration-1",
}

export function BugStatusBadge({ value }: { value: BugStatus }) {
  const { t } = useI18n()
  return (
    <span className={cn(chip, "normal-case", bugStatusClass[value])} data-testid="bug-status">
      {t(`bugStatus.${value}`)}
    </span>
  )
}

export function KeyChip({ children }: { children: React.ReactNode }) {
  return (
    <span className="shrink-0 font-mono text-[11px] whitespace-nowrap font-medium text-muted-foreground">
      {children}
    </span>
  )
}
