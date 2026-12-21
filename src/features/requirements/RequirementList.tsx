import { ListChecks, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react"
import { useI18n } from "@/app/providers/language"
import { useState } from "react"
import { useNavigate } from "react-router"
import { toast } from "sonner"
import { EmptyState } from "@/components/ModuleLayout"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { SCENARIOS_ENABLED, TEST_CASES_ENABLED } from "@/app/features"
import { useDeleteRequirement, useLinks, useRequirements } from "@/lib/queries"
import { nextRequirementKey } from "@/lib/requirement-key"
import { cn } from "@/lib/utils"
import { AiActionButton } from "@/components/AiActionButton"
import { RequirementDialog, type RequirementDraft } from "./RequirementDialog"
import { SuggestRequirementsDialog } from "./SuggestRequirementsDialog"

/**
 * Requirements of one project with add / edit / delete.
 * `compact` is the Project context variant: titles only, no descriptions.
 */
export function RequirementList({
  projectId,
  compact = false,
}: {
  projectId: string
  compact?: boolean
}) {
  const { data: requirements = [], isLoading } = useRequirements(projectId)
  const { data: links = [] } = useLinks(projectId)
  const del = useDeleteRequirement(projectId)
  const navigate = useNavigate()
  const { t, tp } = useI18n()
  const [editing, setEditing] = useState<{ draft: RequirementDraft; n: number } | null>(null)
  const [suggesting, setSuggesting] = useState<number | null>(null)

  const openNew = () =>
    setEditing({
      n: Date.now(),
      draft: {
        projectId,
        key: nextRequirementKey(requirements.map((r) => r.key)),
        title: "",
        body: "",
      },
    })

  const addButton = (
    <Button
      variant={compact ? "ghost" : "default"}
      size="sm"
      onClick={openNew}
      data-testid="add-requirement"
    >
      <Plus /> {t("req.add")}
    </Button>
  )
  const suggestButton = (
    <AiActionButton
      variant={compact ? "ghost" : "outline"}
      size="sm"
      onClick={() => setSuggesting(Date.now())}
      data-testid="suggest-requirements"
    >
      {t("req.suggest")}
    </AiActionButton>
  )

  return (
    <div className="grid gap-2" data-testid="requirement-list">
      {!isLoading && requirements.length === 0 ? (
        compact ? (
          <p className="text-[13px] text-muted-foreground">{t("req.noneCompact")}</p>
        ) : (
          <EmptyState icon={<ListChecks />} title={t("req.noneTitle")}>
            {t("req.noneBody")}
          </EmptyState>
        )
      ) : (
        <ul className={cn("grid", compact ? "divide-y rounded-md border" : "gap-2")}>
          {requirements.map((r) => {
            const count = links.filter((l) => l.requirementId === r.id).length
            return (
              <li
                key={r.id}
                data-testid={`requirement-${r.key}`}
                className={cn(
                  "flex items-start gap-2",
                  compact ? "px-2.5 py-1.5" : "rounded-lg border bg-card p-3",
                )}
              >
                <button
                  type="button"
                  onClick={() => setEditing({ draft: r, n: Date.now() })}
                  className="grid min-w-0 flex-1 gap-1 text-left"
                >
                  <span className="flex min-w-0 items-baseline gap-2">
                    <span className="shrink-0 font-mono text-[11px] font-medium text-muted-foreground">
                      {r.key}
                    </span>
                    <span
                      className={cn(
                        "font-medium hover:underline",
                        compact && "truncate text-[13px]",
                      )}
                    >
                      {r.title}
                    </span>
                  </span>
                  {!compact && r.body && (
                    <span className="line-clamp-2 text-[13px] text-muted-foreground">{r.body}</span>
                  )}
                </button>
                {TEST_CASES_ENABLED && (
                  <span
                    className={cn(
                      "mt-px shrink-0 rounded-md border px-1.5 py-px font-mono text-[11px]",
                      count === 0
                        ? "border-sev-critical/40 text-sev-critical"
                        : "text-muted-foreground",
                    )}
                    title={tp("req.linked", count)}
                  >
                    {count} TC
                  </span>
                )}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t("common.actionsFor", { name: r.key })}
                      className="-my-0.5"
                    >
                      <MoreHorizontal />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => setEditing({ draft: r, n: Date.now() })}>
                      <Pencil /> {t("common.edit")}
                    </DropdownMenuItem>
                    {SCENARIOS_ENABLED && (
                      <DropdownMenuItem onSelect={() => navigate(`/scenarios?requirement=${r.id}`)}>
                        <ListChecks /> {t("req.generate")}
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem
                      variant="destructive"
                      onSelect={() =>
                        del.mutate(r.id, {
                          onSuccess: () => toast.success(t("req.deleted", { key: r.key })),
                          onError: (e) => toast.error(t("common.errorWith", { error: e.message })),
                        })
                      }
                    >
                      <Trash2 /> {t("common.delete")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            )
          })}
        </ul>
      )}
      {compact && (
        <div className="flex flex-wrap gap-1">
          {addButton}
          {suggestButton}
        </div>
      )}
      {!compact && (
        <div className="order-first flex flex-wrap justify-end gap-2">
          {suggestButton}
          {addButton}
        </div>
      )}
      {suggesting !== null && (
        <SuggestRequirementsDialog
          key={suggesting}
          projectId={projectId}
          open
          onOpenChange={(o) => !o && setSuggesting(null)}
        />
      )}
      {editing && (
        <RequirementDialog
          key={editing.n}
          initial={editing.draft}
          open
          onOpenChange={(o) => !o && setEditing(null)}
        />
      )}
    </div>
  )
}
