import { Check, ChevronDown, Pencil, Plus, Undo2, X } from "lucide-react"
import { useI18n } from "@/app/providers/language"
import { useState } from "react"
import { KeyChip, PriorityBadge, TypeBadge } from "@/components/StatusBadges"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { TECHNIQUE_SHORT, type TestCase } from "@/lib/schemas"
import { cn } from "@/lib/utils"

export type Decision = "pending" | "accepted" | "discarded"

export function ScenarioCard({
  tc,
  decision,
  onDecide,
  onChange,
  startEditing = false,
}: {
  tc: TestCase
  decision: Decision
  onDecide: (d: Decision) => void
  onChange: (tc: TestCase) => void
  startEditing?: boolean
}) {
  const [open, setOpen] = useState(startEditing)
  const [editing, setEditing] = useState(startEditing)
  const { t } = useI18n()
  const setStep = (i: number, field: "action" | "data" | "expected", v: string) =>
    onChange({ ...tc, steps: tc.steps.map((x, j) => (j === i ? { ...x, [field]: v } : x)) })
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
          aria-label={open ? t("card.hideSteps") : t("card.showSteps")}
          className="mt-0.5 rounded p-0.5 text-muted-foreground hover:bg-muted"
        >
          <ChevronDown className={cn("size-4 transition-transform", !open && "-rotate-90")} />
        </button>
        <div className="grid min-w-0 flex-1 gap-1.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <KeyChip>{tc.key}</KeyChip>
            {editing ? (
              <Input
                aria-label={t("card.titleLabel")}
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
              title={t(`technique.${tc.technique}`)}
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
          {tc.rationale && (
            <p className="text-[12px] text-muted-foreground italic">{tc.rationale}</p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          {decision === "pending" ? (
            <>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t("card.accept", { key: tc.key })}
                onClick={() => onDecide("accepted")}
                className="text-ok hover:text-ok"
                data-testid="accept"
              >
                <Check />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t("card.edit", { key: tc.key })}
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
                aria-label={t("card.discard", { key: tc.key })}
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
              aria-label={t("card.undo", { key: tc.key })}
              data-testid="undo"
            >
              <Undo2 /> {decision === "accepted" ? t("card.accepted") : t("card.discarded")}
            </Button>
          )}
        </div>
      </div>
      {open && (
        <div className="border-t px-3 py-2.5 text-[13px]">
          {editing ? (
            <Input
              aria-label={t("tc.preconditions")}
              placeholder={t("tc.preconditions")}
              value={tc.preconditions}
              onChange={(e) => onChange({ ...tc, preconditions: e.target.value })}
              className="mb-2 h-7"
            />
          ) : (
            tc.preconditions && (
              <p className="mb-2">
                <span className="text-muted-foreground">{t("tc.preconditions")}: </span>
                {tc.preconditions}
              </p>
            )
          )}
          <ol className="grid gap-2 sm:gap-0">
            <li className="hidden grid-cols-[1.5rem_minmax(0,3fr)_minmax(0,2fr)_minmax(0,4fr)] gap-2 pb-1 text-[12px] font-medium text-muted-foreground sm:grid">
              <span>#</span>
              <span>{t("tc.action")}</span>
              <span>{t("tc.data")}</span>
              <span>{t("tc.expected")}</span>
            </li>
            {tc.steps.map((s, i) => (
              <li
                key={i}
                className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-2 gap-y-1 border-t py-1.5 sm:grid-cols-[1.5rem_minmax(0,3fr)_minmax(0,2fr)_minmax(0,4fr)]"
              >
                <span className="row-span-3 font-mono text-[12px] text-muted-foreground sm:row-span-1">
                  {i + 1}
                </span>
                {editing ? (
                  (["action", "data", "expected"] as const).map((field) => (
                    <Input
                      key={field}
                      aria-label={t("tc.stepField", {
                        field:
                          field === "data"
                            ? t("tc.testData")
                            : field === "action"
                              ? t("tc.action")
                              : t("tc.expectedResult"),
                        n: i + 1,
                      })}
                      placeholder={
                        field === "data"
                          ? t("tc.data")
                          : field === "action"
                            ? t("tc.action")
                            : t("tc.expected")
                      }
                      value={s[field]}
                      onChange={(e) => setStep(i, field, e.target.value)}
                      className={cn("h-7", field === "data" && "font-mono text-[12px]")}
                    />
                  ))
                ) : (
                  <>
                    <span>{s.action}</span>
                    <span className="font-mono text-[12px] text-muted-foreground">
                      {s.data || "—"}
                    </span>
                    <span>{s.expected}</span>
                  </>
                )}
              </li>
            ))}
          </ol>
          {editing && (
            <Button
              variant="ghost"
              size="sm"
              className="mt-1"
              onClick={() =>
                onChange({ ...tc, steps: [...tc.steps, { action: "", data: "", expected: "" }] })
              }
            >
              <Plus /> {t("br.addStep")}
            </Button>
          )}
        </div>
      )}
    </li>
  )
}
