import { Trash2 } from "lucide-react"
import { toast } from "sonner"
import { useI18n } from "@/app/providers/language"
import { Panel } from "@/components/ModuleLayout"
import { Button } from "@/components/ui/button"
import { useDeleteTestDataSet, useTestDataSets } from "@/lib/queries"
import type { TestDataSetRecord } from "@/lib/schemas"

/** The project's last 20 sets; opening one shows it again without an AI call. */
export function TestDataHistory({
  projectId,
  activeId,
  onOpen,
  onDeleted,
}: {
  projectId: string
  activeId: string | null
  onOpen: (r: TestDataSetRecord) => void
  onDeleted: (id: string) => void
}) {
  const { data = [], isLoading } = useTestDataSets(projectId)
  const del = useDeleteTestDataSet(projectId)
  const { t, tp, locale } = useI18n()
  const fmt = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  })

  return (
    <Panel surface="plain" title={t("td.history")} data-testid="td-history">
      {isLoading ? (
        <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
      ) : data.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("td.noHistory")}</p>
      ) : (
        <ul className="divide-y">
          {data.map((r) => {
            const label = r.purpose || r.fields.map((f) => f.name).join(", ")
            return (
              <li
                key={r.id}
                className="flex items-center gap-2 py-2.5"
                data-testid="td-history-item"
                data-active={r.id === activeId}
              >
                <button
                  type="button"
                  onClick={() => onOpen(r)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  aria-label={t("td.openSet", { label })}
                >
                  <span className="min-w-0 truncate text-sm">{label}</span>
                  <span className="shrink-0 text-[12px] text-muted-foreground">
                    {tp("td.rowCount", r.validRows.length)}
                  </span>
                  <span className="ml-auto shrink-0 text-[12px] text-muted-foreground">
                    {fmt.format(new Date(r.createdAt))}
                  </span>
                </button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t("td.deleteSet")}
                  disabled={del.isPending}
                  onClick={() =>
                    del.mutate(r.id, {
                      onSuccess: () => {
                        onDeleted(r.id)
                        toast.success(t("td.deleted"))
                      },
                      onError: (e) => toast.error(t("common.errorWith", { error: e.message })),
                    })
                  }
                  data-testid="delete-td-set"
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
