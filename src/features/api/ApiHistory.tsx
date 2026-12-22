import { Trash2 } from "lucide-react"
import { toast } from "sonner"
import { useI18n } from "@/app/providers/language"
import { Panel } from "@/components/ModuleLayout"
import { Button } from "@/components/ui/button"
import { useApiSuites, useDeleteApiSuite } from "@/lib/queries"
import type { ApiSuiteRecord } from "@/lib/schemas"

/** The project's last 20 suites; opening one shows it again without an AI call. */
export function ApiHistory({
  projectId,
  activeId,
  onOpen,
  onDeleted,
}: {
  projectId: string
  activeId: string | null
  onOpen: (r: ApiSuiteRecord) => void
  onDeleted: (id: string) => void
}) {
  const { data = [], isLoading } = useApiSuites(projectId)
  const del = useDeleteApiSuite(projectId)
  const { t, tp, locale } = useI18n()
  const fmt = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  })

  return (
    <Panel surface="plain" title={t("api.history")} data-testid="api-history">
      {isLoading ? (
        <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
      ) : data.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("api.noHistory")}</p>
      ) : (
        <ul className="divide-y">
          {data.map((r) => (
            <li
              key={r.id}
              className="flex items-center gap-2 py-2.5"
              data-testid="api-history-item"
              data-active={r.id === activeId}
            >
              <button
                type="button"
                onClick={() => onOpen(r)}
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
                aria-label={t("api.openSuite", { label: r.title })}
              >
                <span className="min-w-0 truncate text-sm">{r.title}</span>
                <span className="shrink-0 text-[12px] text-muted-foreground">
                  {tp("api.caseCount", r.result.testCases.length)}
                </span>
                <span className="ml-auto shrink-0 text-[12px] text-muted-foreground">
                  {fmt.format(new Date(r.createdAt))}
                </span>
              </button>
              <Button
                variant="ghost"
                size="icon"
                aria-label={t("api.deleteSuite")}
                disabled={del.isPending}
                onClick={() =>
                  del.mutate(r.id, {
                    onSuccess: () => {
                      onDeleted(r.id)
                      toast.success(t("api.deleted"))
                    },
                    onError: (e) => toast.error(t("common.errorWith", { error: e.message })),
                  })
                }
                data-testid="delete-api-suite"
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
