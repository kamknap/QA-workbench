import { Copy, FileText, MoreHorizontal, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { Panel } from "@/components/ModuleLayout"
import { PriorityBadge, SeverityBadge } from "@/components/StatusBadges"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useBugReports, useDeleteBugReport } from "@/lib/queries"
import type { BugReport } from "@/lib/schemas"

const fmt = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
})

export function BugReportHistory({
  projectId,
  onOpen,
  onDuplicate,
}: {
  projectId: string
  onOpen: (r: BugReport) => void
  onDuplicate: (r: BugReport) => void
}) {
  const { data = [], isLoading } = useBugReports(projectId)
  const del = useDeleteBugReport(projectId)

  return (
    <Panel
      title={`Recent reports${data.length ? ` (${data.length})` : ""}`}
      data-testid="bug-report-history"
    >
      {isLoading ? (
        <p className="text-[13px] text-muted-foreground">Loading…</p>
      ) : data.length === 0 ? (
        <p className="text-[13px] text-muted-foreground">No saved reports in this project yet.</p>
      ) : (
        <ul className="-mx-3 -my-3 divide-y">
          {data.map((r) => (
            <li key={r.id} className="flex items-center gap-2 px-3 py-2" data-testid="history-item">
              <button
                type="button"
                onClick={() => onOpen(r)}
                className="grid min-w-0 flex-1 gap-1 text-left"
              >
                <span className="truncate text-[13px] font-medium hover:underline">{r.title}</span>
                <span className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                  <SeverityBadge value={r.severity} />
                  <PriorityBadge value={r.priority} />
                  <time dateTime={r.createdAt}>{fmt.format(new Date(r.createdAt))}</time>
                </span>
              </button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${r.title}`}>
                    <MoreHorizontal />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => onOpen(r)}>
                    <FileText /> Reopen
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => onDuplicate(r)}>
                    <Copy /> Duplicate
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() =>
                      del.mutate(r.id, { onSuccess: () => toast.success("Report deleted") })
                    }
                  >
                    <Trash2 /> Delete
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
