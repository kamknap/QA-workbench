import { Check, ChevronDown, Pencil, Undo2, X } from "lucide-react"
import { useI18n } from "@/app/providers/language"
import { useState } from "react"
import { KeyChip, PriorityBadge, TypeBadge } from "@/components/StatusBadges"
import { Button } from "@/components/ui/button"
import { TECHNIQUE_SHORT, type TestCase } from "@/lib/schemas"
import { cn } from "@/lib/utils"

/**
 * One saved case in the Scenario Generator review (SPEC 5.2). Accept sets it to
 * approved, Discard deletes the draft, Edit opens the test case panel.
 */
export function ScenarioCard({
  tc,
  busy,
  onAccept,
  onUndo,
  onEdit,
  onDiscard,
}: {
  tc: TestCase
  busy: boolean
  onAccept: () => void
  onUndo: () => void
  onEdit: () => void
  onDiscard: () => void
}) {
  const [open, setOpen] = useState(false)
  const { t } = useI18n()
  const accepted = tc.status === "approved"

  return (
    <li
      data-testid="scenario-card"
      data-key={tc.key}
      data-decision={accepted ? "accepted" : "pending"}
      className={cn("rounded-2xl bg-card transition-colors", accepted && "bg-ok/8")}
    >
      <div className="flex items-start gap-2 p-4">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label={open ? t("card.hideSteps") : t("card.showSteps")}
          className="mt-0.5 rounded-md p-0.5 text-muted-foreground hover:bg-muted"
        >
          <ChevronDown className={cn("size-4 transition-transform", !open && "-rotate-90")} />
        </button>
        <div className="grid min-w-0 flex-1 gap-1.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <KeyChip>{tc.key}</KeyChip>
            <span className="font-medium">{tc.title}</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
            <TypeBadge value={tc.type} />
            <span
              title={t(`technique.${tc.technique}`)}
              className="font-mono text-[13px] text-foreground"
            >
              {TECHNIQUE_SHORT[tc.technique]}
            </span>
            <PriorityBadge value={tc.priority} />
            {tc.requirementKeys.map((k) => (
              <span key={k} className="font-mono text-[13px] text-muted-foreground">
                {k}
              </span>
            ))}
          </div>
          {tc.rationale && <p className="text-[13px] text-muted-foreground">{tc.rationale}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          {accepted ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={onUndo}
              disabled={busy}
              aria-label={t("card.undo", { key: tc.key })}
              data-testid="undo"
            >
              <Undo2 /> {t("card.accepted")}
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t("card.accept", { key: tc.key })}
              onClick={onAccept}
              disabled={busy}
              className="text-ok hover:text-ok"
              data-testid="accept"
            >
              <Check />
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t("card.edit", { key: tc.key })}
            onClick={onEdit}
            disabled={busy}
            data-testid="edit"
          >
            <Pencil />
          </Button>
          {!accepted && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t("card.discard", { key: tc.key })}
              onClick={onDiscard}
              disabled={busy}
              className="text-muted-foreground hover:text-destructive"
              data-testid="discard"
            >
              <X />
            </Button>
          )}
        </div>
      </div>
      {open && (
        <div className="mx-4 border-t py-3 text-sm">
          {tc.preconditions && (
            <p className="mb-2">
              <span className="text-muted-foreground">{t("tc.preconditions")}: </span>
              {tc.preconditions}
            </p>
          )}
          <ol className="grid gap-2 sm:gap-0">
            <li className="hidden grid-cols-[1.5rem_minmax(0,3fr)_minmax(0,2fr)_minmax(0,4fr)] gap-2 pb-1 text-[13px] font-medium text-muted-foreground sm:grid">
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
                <span className="row-span-3 font-mono text-[13px] text-muted-foreground sm:row-span-1">
                  {i + 1}
                </span>
                <span>{s.action}</span>
                <span className="font-mono text-[13px] text-muted-foreground">{s.data || "—"}</span>
                <span>{s.expected}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </li>
  )
}
