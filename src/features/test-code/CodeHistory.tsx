import { Trash2 } from "lucide-react"
import { toast } from "sonner"
import { useI18n } from "@/app/providers/language"
import { Panel } from "@/components/ModuleLayout"
import { KeyChip } from "@/components/StatusBadges"
import { Button } from "@/components/ui/button"
import { useDeleteGeneratedCode, useGeneratedCode } from "@/lib/queries"
import type { GeneratedCodeRecord } from "@/lib/schemas"

/** The project's last 20 generations; opening one shows it again without an AI call. */
export function CodeHistory({
  projectId,
  activeId,
  keyOf,
  onOpen,
  onDeleted,
}: {
  projectId: string
  activeId: string | null
  /** Test case key for an id, or null when the case was deleted. */
  keyOf: (id: string) => string | null
  onOpen: (r: GeneratedCodeRecord) => void
  onDeleted: (id: string) => void
}) {
  const { data = [], isLoading } = useGeneratedCode(projectId)
  const del = useDeleteGeneratedCode(projectId)
  const { t, tp, locale } = useI18n()
  const fmt = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  })

  return (
    <Panel surface="plain" title={t("code.history")} data-testid="code-history">
      {isLoading ? (
        <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
      ) : data.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("code.noHistory")}</p>
      ) : (
        <ul className="divide-y">
          {data.map((r) => {
            const keys = r.testCaseIds.map(keyOf).filter((k): k is string => !!k)
            const label =
              keys.length > 0 ? keys.join(", ") : r.scenarioText.split("\n")[0]!.slice(0, 80)
            return (
              <li
                key={r.id}
                className="flex items-center gap-2 py-2.5"
                data-testid="code-history-item"
                data-active={r.id === activeId}
              >
                <button
                  type="button"
                  onClick={() => onOpen(r)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  aria-label={t("code.openGeneration", { label })}
                >
                  {keys.length > 0 ? (
                    <KeyChip>{label}</KeyChip>
                  ) : (
                    <span className="truncate text-sm">{label}</span>
                  )}
                  <span className="shrink-0 text-[12px] text-muted-foreground">
                    {tp("code.files", r.files.length)}
                  </span>
                  <span className="ml-auto shrink-0 text-[12px] text-muted-foreground">
                    {fmt.format(new Date(r.createdAt))}
                  </span>
                </button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t("code.deleteGeneration")}
                  className="text-muted-foreground hover:text-destructive"
                  onClick={() =>
                    del.mutate(r.id, {
                      onSuccess: () => {
                        toast.success(t("code.deleted"))
                        onDeleted(r.id)
                      },
                      onError: (e) => toast.error(t("common.errorWith", { error: e.message })),
                    })
                  }
                  data-testid="delete-generation"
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
