import { Check, ChevronDown, Pencil, Undo2, X } from "lucide-react"
import { useState } from "react"
import { KeyChip, PriorityBadge, TypeBadge } from "@/components/StatusBadges"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { TECHNIQUE_LABELS, TECHNIQUE_SHORT, type TestCase } from "@/lib/schemas"
import { cn } from "@/lib/utils"

export type Decision = "pending" | "accepted" | "discarded"

export function ScenarioCard({
  tc,
  decision,
  onDecide,
  onChange,
}: {
  tc: TestCase
  decision: Decision
  onDecide: (d: Decision) => void
  onChange: (tc: TestCase) => void
}) {
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const discarded = decision === "discarded"

  return (
    <li
      data-testid="scenario-card"
      data-decision={decision}
      className={cn(
        "rounded-lg border bg-card transition-colors",
        decision === "accepted" && "border-ok/50 bg-ok/[0.04]",
        discarded && "opacity-55",
      )}
    >
      <div className="flex items-start gap-2 p-3">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label={open ? "Hide steps" : "Show steps"}
          className="mt-0.5 rounded p-0.5 text-muted-foreground hover:bg-muted"
        >
          <ChevronDown className={cn("size-4 transition-transform", !open && "-rotate-90")} />
        </button>
        <div className="grid min-w-0 flex-1 gap-1.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <KeyChip>{tc.key}</KeyChip>
            {editing ? (
              <Input
                aria-label="Test case title"
                value={tc.title}
                onChange={(e) => onChange({ ...tc, title: e.target.value })}
                className="h-7 flex-1"
                autoFocus
              />
            ) : (
              <span className={cn("font-medium", discarded && "line-through")}>{tc.title}</span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <TypeBadge value={tc.type} />
            <span
              title={TECHNIQUE_LABELS[tc.technique]}
              className="rounded-md bg-accent px-1.5 py-px font-mono text-[11px] font-medium text-accent-foreground"
            >
              {TECHNIQUE_SHORT[tc.technique]}
            </span>
            <PriorityBadge value={tc.priority} />
            {tc.requirementKeys.map((k) => (
              <span
                key={k}
                className="rounded-md border px-1.5 py-px font-mono text-[11px] text-muted-foreground"
              >
                {k}
              </span>
            ))}
          </div>
          <p className="text-[12px] text-muted-foreground italic">{tc.rationale}</p>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          {decision === "pending" ? (
            <>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Accept ${tc.key}`}
                onClick={() => onDecide("accepted")}
                className="text-ok hover:text-ok"
                data-testid="accept"
              >
                <Check />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Edit ${tc.key}`}
                aria-pressed={editing}
                onClick={() => {
                  setEditing((e) => !e)
                  setOpen(true)
                }}
                data-testid="edit"
              >
                <Pencil />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Discard ${tc.key}`}
                onClick={() => onDecide("discarded")}
                className="text-muted-foreground hover:text-destructive"
                data-testid="discard"
              >
                <X />
              </Button>
            </>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onDecide("pending")}
              aria-label={`Undo decision for ${tc.key}`}
              data-testid="undo"
            >
              <Undo2 /> {decision === "accepted" ? "Accepted" : "Discarded"}
            </Button>
          )}
        </div>
      </div>
      {open && (
        <div className="border-t px-3 py-2.5 text-[13px]">
          {tc.preconditions && (
            <p className="mb-2">
              <span className="text-muted-foreground">Preconditions: </span>
              {tc.preconditions}
            </p>
          )}
          <ol className="grid gap-2 sm:gap-0">
            <li className="hidden grid-cols-[1.5rem_minmax(0,3fr)_minmax(0,2fr)_minmax(0,4fr)] gap-2 pb-1 text-[11px] font-medium text-muted-foreground uppercase sm:grid">
              <span>#</span>
              <span>Action</span>
              <span>Data</span>
              <span>Expected</span>
            </li>
            {tc.steps.map((s, i) => (
              <li
                key={i}
                className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-2 border-t py-1.5 sm:grid-cols-[1.5rem_minmax(0,3fr)_minmax(0,2fr)_minmax(0,4fr)]"
              >
                <span className="row-span-3 font-mono text-[12px] text-muted-foreground sm:row-span-1">
                  {i + 1}
                </span>
                <span>{s.action}</span>
                <span className="font-mono text-[12px] text-muted-foreground">{s.data || "—"}</span>
                {editing ? (
                  <Input
                    aria-label={`Expected result, step ${i + 1}`}
                    value={s.expected}
                    onChange={(e) =>
                      onChange({
                        ...tc,
                        steps: tc.steps.map((x, j) =>
                          j === i ? { ...x, expected: e.target.value } : x,
                        ),
                      })
                    }
                    className="h-7"
                  />
                ) : (
                  <span>{s.expected}</span>
                )}
              </li>
            ))}
          </ol>
        </div>
      )}
    </li>
  )
}
