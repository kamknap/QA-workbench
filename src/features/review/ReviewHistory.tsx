import { Trash2 } from "lucide-react"
import { toast } from "sonner"
import { useI18n } from "@/app/providers/language"
import { Panel } from "@/components/ModuleLayout"
import { KeyChip } from "@/components/StatusBadges"
import { Button } from "@/components/ui/button"
import { useDeleteReview, useReviews } from "@/lib/queries"
import type { RequirementReviewRecord } from "@/lib/schemas"
import { ScoreBadge } from "./ReviewResultView"

/** The project's last 20 reviews; opening one shows it again without an AI call. */
export function ReviewHistory({
  projectId,
  activeId,
  onOpen,
  onDeleted,
}: {
  projectId: string
  activeId: string | null
  onOpen: (r: RequirementReviewRecord) => void
  onDeleted: (id: string) => void
}) {
  const { data = [], isLoading } = useReviews(projectId)
  const del = useDeleteReview(projectId)
  const { t, locale } = useI18n()
  const fmt = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  })

  return (
    <Panel surface="plain" title={t("rev.history")} data-testid="review-history">
      {isLoading ? (
        <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
      ) : data.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("rev.noHistory")}</p>
      ) : (
        <ul className="divide-y">
          {data.map((r) => (
            <li
              key={r.id}
              className="flex items-center gap-2 py-2.5"
              data-testid="review-history-item"
              data-active={r.id === activeId}
            >
              <button
                type="button"
                onClick={() => onOpen(r)}
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
                aria-label={t("rev.openReview", {
                  title: r.inputText.split("\n")[0]!.slice(0, 80),
                })}
              >
                <ScoreBadge score={r.result.testabilityScore} />
                {r.requirementKey && <KeyChip>{r.requirementKey}</KeyChip>}
                <span className="truncate text-sm">{r.inputText.split("\n")[0]}</span>
                <span className="ml-auto shrink-0 text-[12px] text-muted-foreground">
                  {fmt.format(new Date(r.createdAt))}
                </span>
              </button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t("rev.deleteReview")}
                className="text-muted-foreground hover:text-destructive"
                onClick={() =>
                  del.mutate(r.id, {
                    onSuccess: () => {
                      toast.success(t("rev.deleted"))
                      onDeleted(r.id)
                    },
                    onError: (e) => toast.error(t("common.errorWith", { error: e.message })),
                  })
                }
                data-testid="delete-review"
              >
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}
