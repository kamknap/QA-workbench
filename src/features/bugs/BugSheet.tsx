import { ArrowRight, FileText, Trash2 } from "lucide-react"
import { useState } from "react"
import { Link } from "react-router"
import { toast } from "sonner"
import { useI18n, useOutputLanguage } from "@/app/providers/language"
import { BugStatusBadge } from "@/components/StatusBadges"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { BugReportEditor } from "@/features/bug-report/BugReportEditor"
import { bugReportToJiraMarkdown } from "@/lib/format/bug-report"
import {
  useBugStatusHistory,
  useDeleteBugReport,
  useSaveBugReport,
  useSetBugStatus,
} from "@/lib/queries"
import { BUG_STATUSES, type BugReport, type BugReportDraft, type BugStatus } from "@/lib/schemas"

/** One bug of the tracker: status, history and every field of the report. */
export function BugSheet({ bug, onClose }: { bug: BugReport | null; onClose: () => void }) {
  return (
    <Sheet open={!!bug} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-xl" data-testid="bug-sheet">
        {bug && <BugDetails key={bug.id} bug={bug} onClose={onClose} />}
      </SheetContent>
    </Sheet>
  )
}

const draftOf = (b: BugReport): BugReportDraft => ({
  title: b.title,
  steps: b.steps.length ? b.steps : [""],
  expected: b.expected,
  actual: b.actual,
  environment: b.environment,
  severity: b.severity,
  priority: b.priority,
  notesForReporter: b.notesForReporter,
})

function BugDetails({ bug, onClose }: { bug: BugReport; onClose: () => void }) {
  const { t, locale } = useI18n()
  const { lang: out } = useOutputLanguage()
  const [draft, setDraft] = useState(() => draftOf(bug))
  const [confirmDelete, setConfirmDelete] = useState(false)
  const setStatus = useSetBugStatus(bug.projectId)
  const save = useSaveBugReport(bug.projectId)
  const del = useDeleteBugReport(bug.projectId)
  const { data: history = [] } = useBugStatusHistory(bug.id)
  const dateFmt = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
  })
  const timeFmt = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  })
  const fail = (e: Error) => toast.error(t("common.errorWith", { error: e.message }))

  const changeStatus = (status: BugStatus) =>
    setStatus.mutate(
      { id: bug.id, status },
      {
        onSuccess: () =>
          toast.success(t("bugs.statusSet", { key: bug.key, status: t(`bugStatus.${status}`) })),
        onError: fail,
      },
    )

  const onSave = () => {
    if (!draft.title.trim()) {
      toast.error(t("br.titleRequired"))
      return
    }
    save.mutate(
      {
        id: bug.id,
        rawNotes: bug.rawNotes,
        draft,
        assetIds: bug.assetIds,
        generated: bug.generated,
        markdown: bugReportToJiraMarkdown(draft, out),
      },
      { onSuccess: () => toast.success(t("bugs.saved", { key: bug.key })), onError: fail },
    )
  }

  return (
    <>
      <SheetHeader className="border-b pr-12">
        <SheetTitle className="flex items-baseline gap-2 font-semibold">
          <span className="shrink-0 font-mono text-sm whitespace-nowrap text-muted-foreground">
            {bug.key}
          </span>
          <span className="truncate">{bug.title}</span>
        </SheetTitle>
        <SheetDescription>
          {t("bugs.createdOn", { date: dateFmt.format(new Date(bug.createdAt)) })}
        </SheetDescription>
      </SheetHeader>

      <div className="grid flex-1 content-start gap-6 overflow-y-auto px-6 py-5">
        <div className="grid gap-1.5 sm:max-w-60">
          <Label htmlFor="bug-status">{t("filter.status")}</Label>
          <Select value={bug.status} onValueChange={(v) => changeStatus(v as BugStatus)}>
            <SelectTrigger id="bug-status" className="w-full" data-testid="bug-status-select">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {BUG_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {t(`bugStatus.${s}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <BugReportEditor
          value={draft}
          onChange={setDraft}
          onSave={onSave}
          saving={save.isPending}
        />

        <section aria-labelledby="bug-history-title" className="grid gap-2">
          <h3 id="bug-history-title" className="text-sm font-medium">
            {t("bugs.history")}
          </h3>
          <ol className="grid gap-1.5" data-testid="bug-history">
            {history.map((h) => (
              <li key={h.id} className="flex flex-wrap items-center gap-1.5 text-sm">
                <time dateTime={h.createdAt} className="w-28 shrink-0 text-muted-foreground">
                  {timeFmt.format(new Date(h.createdAt))}
                </time>
                {h.fromStatus ? (
                  <>
                    <BugStatusBadge value={h.fromStatus} />
                    <ArrowRight className="size-3 text-muted-foreground" aria-label="→" />
                    <BugStatusBadge value={h.toStatus} />
                  </>
                ) : (
                  <span>{t("bugs.historyCreated", { status: t(`bugStatus.${h.toStatus}`) })}</span>
                )}
              </li>
            ))}
          </ol>
        </section>
      </div>

      <SheetFooter className="flex-row flex-wrap items-center gap-2 border-t">
        {confirmDelete ? (
          <>
            <span role="alert" className="mr-auto text-sm">
              {t("bugs.confirmDelete", { key: bug.key })}
            </span>
            <Button
              variant="destructive"
              size="sm"
              onClick={() =>
                del.mutate(bug.id, {
                  onSuccess: () => {
                    toast.success(t("bugs.deleted", { key: bug.key }))
                    onClose()
                  },
                  onError: fail,
                })
              }
              data-testid="confirm-delete-bug"
            >
              {t("common.delete")}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>
              {t("common.keep")}
            </Button>
          </>
        ) : (
          <>
            <Button variant="outline" size="sm" asChild>
              <Link to="/bug-report" state={{ openBug: bug }} data-testid="open-in-polisher">
                <FileText /> {t("bugs.openInPolisher")}
              </Link>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="ml-auto"
              onClick={() => setConfirmDelete(true)}
              data-testid="delete-bug"
            >
              <Trash2 /> {t("common.delete")}
            </Button>
          </>
        )}
      </SheetFooter>
    </>
  )
}
