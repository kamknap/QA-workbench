import type { Priority, Severity, TestStatus, TestType } from "@/lib/schemas"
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
  return <span className={cn(chip, sevClass[value])}>{value}</span>
}

const prioArrow: Record<Priority, string> = {
  highest: "↑↑",
  high: "↑",
  medium: "=",
  low: "↓",
  lowest: "↓↓",
}

export function PriorityBadge({ value }: { value: Priority }) {
  return (
    <span className={cn(chip, "border-border text-muted-foreground")}>
      <span className="mr-1 font-mono" aria-hidden>
        {prioArrow[value]}
      </span>
      {value}
    </span>
  )
}

const typeClass: Record<TestType, string> = {
  positive: "text-ok border-ok/35 bg-ok/10",
  negative: "text-sev-critical border-sev-critical/35 bg-sev-critical/10",
  boundary: "text-sev-minor border-sev-minor/35 bg-sev-minor/10",
}

export function TypeBadge({ value }: { value: TestType }) {
  return <span className={cn(chip, typeClass[value])}>{value}</span>
}

export function StatusBadge({ value }: { value: TestStatus }) {
  return (
    <span
      className={cn(
        chip,
        value === "approved"
          ? "border-primary/35 bg-primary/10 text-primary"
          : "border-border text-muted-foreground",
      )}
    >
      {value}
    </span>
  )
}

export function KeyChip({ children }: { children: React.ReactNode }) {
  return <span className="font-mono text-[11px] font-medium text-muted-foreground">{children}</span>
}
