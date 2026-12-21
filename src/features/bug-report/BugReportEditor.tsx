import { AlertCircle, Check, Plus, X } from "lucide-react"
import { useI18n, useOutputLanguage } from "@/app/providers/language"
import { CopyButton } from "@/components/CopyButton"
import { INLINE, InlineField } from "@/components/InlineField"
import { Panel } from "@/components/ModuleLayout"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { bugReportToJiraMarkdown, bugReportToPlainText } from "@/lib/format/bug-report"
import {
  prioritySchema,
  severitySchema,
  type BugReportDraft,
  type Priority,
  type Severity,
} from "@/lib/schemas"
import { cn } from "@/lib/utils"

const TITLE_MAX = 120

export function BugReportEditor({
  value,
  onChange,
  onSave,
  saving,
  saved = false,
}: {
  value: BugReportDraft
  onChange: (v: BugReportDraft) => void
  onSave: () => void
  saving: boolean
  /** The report on screen is stored and unchanged. */
  saved?: boolean
}) {
  const { t } = useI18n()
  const { lang: out } = useOutputLanguage()
  const set = <K extends keyof BugReportDraft>(k: K, v: BugReportDraft[K]) =>
    onChange({ ...value, [k]: v })
  const setStep = (i: number, s: string) =>
    set(
      "steps",
      value.steps.map((x, j) => (j === i ? s : x)),
    )

  return (
    <Panel
      surface="raised"
      title={t("br.report")}
      data-testid="bug-report-result"
      actions={
        <>
          <CopyButton
            label="Jira"
            aria-label={t("br.copyJira")}
            getText={() => bugReportToJiraMarkdown(value, out)}
            data-testid="copy-jira"
          />
          <CopyButton
            label={t("br.textLabel")}
            aria-label={t("br.copyText")}
            getText={() => bugReportToPlainText(value, out)}
            data-testid="copy-text"
          />
          <Button
            size="sm"
            variant={saved ? "tonal" : "default"}
            onClick={onSave}
            disabled={saving}
            data-testid="save-bug-report"
          >
            {saved && <Check aria-hidden />} {saved ? t("br.saved") : t("common.save")}
          </Button>
        </>
      }
    >
      <div className="grid gap-6">
        {value.notesForReporter.length > 0 && (
          <div
            role="note"
            className="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-2.5 gap-y-1 rounded-xl bg-note px-4 py-3.5"
            data-testid="notes-for-reporter"
          >
            <AlertCircle className="mt-px size-4.5 text-warn" aria-hidden />
            <p className="font-semibold">{t("br.missingInfo")}</p>
            <ul className="col-start-2 grid gap-1">
              {value.notesForReporter.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </div>
        )}

        <div>
          <div className="flex items-baseline justify-between">
            <Label htmlFor="br-title">{t("br.titleLabel")}</Label>
            <span
              className={cn(
                "font-mono text-[12px] text-muted-foreground",
                value.title.length > TITLE_MAX && "text-destructive",
              )}
              aria-live="polite"
            >
              {value.title.length}/{TITLE_MAX}
            </span>
          </div>
          <InlineField
            id="br-title"
            singleLine
            value={value.title}
            onChange={(v) => set("title", v)}
            aria-invalid={value.title.length > TITLE_MAX}
            className="mt-0.5 text-[22px] leading-snug font-semibold tracking-tight md:text-[23px]"
          />
        </div>

        <fieldset>
          <legend className="text-[13px] font-medium text-muted-foreground">{t("br.steps")}</legend>
          <ol className="divide-y" data-testid="steps-list">
            {value.steps.map((s, i) => (
              <li
                key={i}
                className="group grid min-h-11 grid-cols-[1.75rem_minmax(0,1fr)_2.25rem] items-center"
              >
                <span className="font-mono text-[13px] text-muted-foreground">{i + 1}</span>
                <InlineField
                  singleLine
                  aria-label={t("br.step", { n: i + 1 })}
                  value={s}
                  onChange={(v) => setStep(i, v)}
                />
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t("br.removeStep", { n: i + 1 })}
                  disabled={value.steps.length === 1}
                  onClick={() =>
                    set(
                      "steps",
                      value.steps.filter((_, j) => j !== i),
                    )
                  }
                  className="ml-auto text-muted-foreground focus-visible:opacity-100 pointer-fine:opacity-0 pointer-fine:group-focus-within:opacity-100 pointer-fine:group-hover:opacity-100 disabled:!opacity-0"
                >
                  <X />
                </Button>
              </li>
            ))}
          </ol>
          <Button
            variant="ghost"
            size="sm"
            className="ml-3.5 text-primary hover:text-primary"
            onClick={() => set("steps", [...value.steps, ""])}
          >
            <Plus aria-hidden /> {t("br.addStep")}
          </Button>
        </fieldset>

        <div className="grid gap-6 md:grid-cols-2">
          <div>
            <Label htmlFor="br-expected">{t("br.expected")}</Label>
            <InlineField
              id="br-expected"
              rows={3}
              value={value.expected}
              onChange={(v) => set("expected", v)}
              className="mt-0.5 min-h-20"
            />
          </div>
          <div>
            <Label htmlFor="br-actual">{t("br.actual")}</Label>
            <InlineField
              id="br-actual"
              rows={3}
              value={value.actual}
              onChange={(v) => set("actual", v)}
              className="mt-0.5 min-h-20"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-x-6 gap-y-4 border-t pt-4.5 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <div className="max-sm:col-span-2">
            <Label htmlFor="br-env">{t("br.environment")}</Label>
            <InlineField
              id="br-env"
              singleLine
              value={value.environment}
              onChange={(v) => set("environment", v)}
              className="mt-0.5"
            />
          </div>
          <div>
            <Label htmlFor="br-severity">{t("br.severity")}</Label>
            <Select value={value.severity} onValueChange={(v) => set("severity", v as Severity)}>
              <SelectTrigger
                id="br-severity"
                className={cn(INLINE, "mt-0.5")}
                data-testid="severity"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {severitySchema.options.map((s) => (
                  <SelectItem key={s} value={s}>
                    {t(`severity.${s}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="br-priority">{t("br.priority")}</Label>
            <Select value={value.priority} onValueChange={(v) => set("priority", v as Priority)}>
              <SelectTrigger
                id="br-priority"
                className={cn(INLINE, "mt-0.5")}
                data-testid="priority"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {prioritySchema.options.map((s) => (
                  <SelectItem key={s} value={s}>
                    {t(`priority.${s}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>
    </Panel>
  )
}
