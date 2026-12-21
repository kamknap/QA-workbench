import { Copy, FileText, MoreHorizontal, Trash2 } from "lucide-react"
import { useI18n } from "@/app/providers/language"
import { toast } from "sonner"
import { Panel } from "@/components/ModuleLayout"
import { Link } from "react-router"
import { BugStatusBadge, KeyChip, PriorityBadge, SeverityBadge } from "@/components/StatusBadges"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useBugReports, useDeleteBugReport } from "@/lib/queries"
import type { BugReport } from "@/lib/schemas"

/** The history panel shows the newest reports; the Bugs page lists all of them. */
const RECENT = 10

export function BugReportHistory({
  projectId,
  onOpen,
  onDuplicate,
  onDeleted,
}: {
  projectId: string
  onOpen: (r: BugReport) => void
  onDuplicate: (r: BugReport) => void
  onDeleted?: (id: string) => void
}) {
  const { data = [], isLoading } = useBugReports(projectId)
  const del = useDeleteBugReport(projectId)
  const { t, locale } = useI18n()
  const fmt = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  })

  return (
    <Panel
      title={t("br.recent")}
      actions={
        data.length > RECENT ? (
          <Link to="/bugs" className="text-[13px] text-primary hover:underline">
            {t("br.allBugs", { n: data.length })}
          </Link>
        ) : undefined
      }
      data-testid="bug-report-history"
    >
      {isLoading ? (
        <p className="text-[13px] text-muted-foreground">{t("common.loading")}</p>
      ) : data.length === 0 ? (
        <p className="text-[13px] text-muted-foreground">{t("br.noReports")}</p>
      ) : (
        <ul className="-mx-3 -my-3 divide-y">
          {data.slice(0, RECENT).map((r) => (
            <li key={r.id} className="flex items-center gap-2 px-3 py-2" data-testid="history-item">
              <button
                type="button"
                onClick={() => onOpen(r)}
                className="grid min-w-0 flex-1 gap-1 text-left"
              >
                <span className="flex min-w-0 items-baseline gap-2">
                  <KeyChip>{r.key}</KeyChip>
                  <span className="truncate text-[13px] font-medium hover:underline">
                    {r.title}
                  </span>
                </span>
                <span className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                  <BugStatusBadge value={r.status} />
                  <SeverityBadge value={r.severity} />
                  <PriorityBadge value={r.priority} />
                  <time dateTime={r.createdAt}>{fmt.format(new Date(r.createdAt))}</time>
                </span>
              </button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t("common.actionsFor", { name: r.title })}
                  >
                    <MoreHorizontal />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => onOpen(r)}>
                    <FileText /> {t("br.reopen")}
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => onDuplicate(r)}>
                    <Copy /> {t("br.duplicate")}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() =>
                      del.mutate(r.id, {
                        onSuccess: () => {
                          onDeleted?.(r.id)
                          toast.success(t("br.deleted"))
                        },
                        onError: (e) => toast.error(t("common.errorWith", { error: e.message })),
                      })
                    }
                  >
                    <Trash2 /> {t("common.delete")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}
