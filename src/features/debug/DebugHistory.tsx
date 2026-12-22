import { Trash2 } from "lucide-react"
import { toast } from "sonner"
import { useI18n } from "@/app/providers/language"
import { Panel } from "@/components/ModuleLayout"
import { Button } from "@/components/ui/button"
import { useDebugSessions, useDeleteDebugSession } from "@/lib/queries"
import type { DebugSessionRecord } from "@/lib/schemas"
import { CategoryBadge } from "./DebugResultView"

/** The project's last 20 analyses; opening one shows it again without an AI call. */
export function DebugHistory({
  projectId,
  activeId,
  onOpen,
  onDeleted,
}: {
  projectId: string
  activeId: string | null
  onOpen: (r: DebugSessionRecord) => void
  onDeleted: (id: string) => void
}) {
  const { data = [], isLoading } = useDebugSessions(projectId)
  const del = useDeleteDebugSession(projectId)
  const { t, locale } = useI18n()
  const fmt = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  })

  return (
    <Panel surface="plain" title={t("dbg.history")} data-testid="debug-history">
      {isLoading ? (
        <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
      ) : data.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("dbg.noHistory")}</p>
      ) : (
        <ul className="divide-y">
          {data.map((r) => {
            const label = r.input.error.split("\n")[0]!.slice(0, 100)
            return (
              <li
                key={r.id}
                className="flex items-center gap-2 py-2.5"
                data-testid="debug-history-item"
                data-active={r.id === activeId}
              >
                <button
                  type="button"
                  onClick={() => onOpen(r)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  aria-label={t("dbg.openSession", { label })}
                >
                  <CategoryBadge category={r.result.category} />
                  <span className="min-w-0 truncate font-mono text-[12px]">{label}</span>
                  <span className="ml-auto shrink-0 text-[12px] text-muted-foreground">
                    {fmt.format(new Date(r.createdAt))}
                  </span>
                </button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t("dbg.deleteSession")}
                  disabled={del.isPending}
                  onClick={() =>
                    del.mutate(r.id, {
                      onSuccess: () => {
                        onDeleted(r.id)
                        toast.success(t("dbg.deleted"))
                      },
                      onError: (e) => toast.error(t("common.errorWith", { error: e.message })),
                    })
                  }
                  data-testid="delete-debug-session"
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
