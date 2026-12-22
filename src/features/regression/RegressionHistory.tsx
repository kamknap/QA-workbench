import { Trash2 } from "lucide-react"
import { toast } from "sonner"
import { useI18n } from "@/app/providers/language"
import { Panel } from "@/components/ModuleLayout"
import { Button } from "@/components/ui/button"
import { useDeleteRegressionRun, useRegressionRuns } from "@/lib/queries"
import type { RegressionRunRecord } from "@/lib/schemas"

/** The project's last 20 runs; opening one shows it again without an AI call. */
export function RegressionHistory({
  projectId,
  activeId,
  onOpen,
  onDeleted,
}: {
  projectId: string
  activeId: string | null
  onOpen: (r: RegressionRunRecord) => void
  onDeleted: (id: string) => void
}) {
  const { data = [], isLoading } = useRegressionRuns(projectId)
  const del = useDeleteRegressionRun(projectId)
  const { t, tp, locale } = useI18n()
  const fmt = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  })

  return (
    <Panel surface="plain" title={t("reg.history")} data-testid="reg-history">
      {isLoading ? (
        <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
      ) : data.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("reg.noHistory")}</p>
      ) : (
        <ul className="divide-y">
          {data.map((r) => {
            const label = r.changeText.split("\n")[0]!.slice(0, 100)
            return (
              <li
                key={r.id}
                className="flex items-center gap-2 py-2.5"
                data-testid="reg-history-item"
                data-active={r.id === activeId}
              >
                <button
                  type="button"
                  onClick={() => onOpen(r)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  aria-label={t("reg.openRun", { label })}
                >
                  <span className="min-w-0 truncate text-sm">{label}</span>
                  <span className="shrink-0 text-[12px] text-muted-foreground">
                    {tp("reg.caseCount", r.result.selected.length)}
                  </span>
                  <span className="ml-auto shrink-0 text-[12px] text-muted-foreground">
                    {fmt.format(new Date(r.createdAt))}
                  </span>
                </button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t("reg.deleteRun")}
                  disabled={del.isPending}
                  onClick={() =>
                    del.mutate(r.id, {
                      onSuccess: () => {
                        onDeleted(r.id)
                        toast.success(t("reg.deleted"))
                      },
                      onError: (e) => toast.error(t("common.errorWith", { error: e.message })),
                    })
                  }
                  data-testid="delete-reg-run"
                >
                  <Trash2 />
                </Button>
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}
