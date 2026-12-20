import { AlertTriangle, Plus, Save, X } from "lucide-react"
import { useI18n, useOutputLanguage } from "@/app/providers/language"
import { CopyButton } from "@/components/CopyButton"
import { Panel } from "@/components/ModuleLayout"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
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
}: {
  value: BugReportDraft
  onChange: (v: BugReportDraft) => void
  onSave: () => void
  saving: boolean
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
    <div className="grid gap-4" data-testid="bug-report-result">
      {value.notesForReporter.length > 0 && (
        <div
          role="note"
          className="grid gap-1.5 rounded-lg border border-warn/40 bg-warn/10 px-3 py-2.5"
          data-testid="notes-for-reporter"
        >
          <p className="flex items-center gap-1.5 text-[13px] font-medium">
            <AlertTriangle className="size-3.5 text-warn" aria-hidden />
            {t("br.missingInfo")}
          </p>
          <ul className="ml-5 list-disc text-[13px] text-muted-foreground">
            {value.notesForReporter.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </div>
      )}

      <Panel
        title={t("br.report")}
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
            <Button size="sm" onClick={onSave} disabled={saving} data-testid="save-bug-report">
              <Save aria-hidden /> {t("common.save")}
            </Button>
          </>
        }
      >
        <div className="grid gap-4">
          <div className="grid gap-1.5">
            <div className="flex items-baseline justify-between">
              <Label htmlFor="br-title">{t("br.titleLabel")}</Label>
              <span
                className={cn(
                  "font-mono text-[11px] text-muted-foreground",
                  value.title.length > TITLE_MAX && "text-destructive",
                )}
                aria-live="polite"
              >
                {value.title.length}/{TITLE_MAX}
              </span>
            </div>
            <Input
              id="br-title"
              value={value.title}
              onChange={(e) => set("title", e.target.value)}
              aria-invalid={value.title.length > TITLE_MAX}
              className="font-medium"
            />
          </div>

          <fieldset className="grid gap-1.5">
            <legend className="mb-1.5 text-sm font-medium">{t("br.steps")}</legend>
            <ol className="grid gap-1.5" data-testid="steps-list">
              {value.steps.map((s, i) => (
                <li key={i} className="flex items-center gap-1.5">
                  <span className="w-5 shrink-0 text-right font-mono text-[12px] text-muted-foreground">
                    {i + 1}.
                  </span>
                  <Input
                    aria-label={t("br.step", { n: i + 1 })}
                    value={s}
                    onChange={(e) => setStep(i, e.target.value)}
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
                    className="text-muted-foreground"
                  >
                    <X />
                  </Button>
                </li>
              ))}
            </ol>
            <div className="pl-5">
              <Button variant="ghost" size="sm" onClick={() => set("steps", [...value.steps, ""])}>
                <Plus aria-hidden /> {t("br.addStep")}
              </Button>
            </div>
          </fieldset>

          <div className="grid gap-3 md:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="br-expected">{t("br.expected")}</Label>
              <Textarea
                id="br-expected"
                rows={3}
                value={value.expected}
                onChange={(e) => set("expected", e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="br-actual">{t("br.actual")}</Label>
              <Textarea
                id="br-actual"
                rows={3}
                value={value.actual}
                onChange={(e) => set("actual", e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_9rem_9rem]">
            <div className="grid gap-1.5">
              <Label htmlFor="br-env">{t("br.environment")}</Label>
              <Input
                id="br-env"
                value={value.environment}
                onChange={(e) => set("environment", e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="br-severity">{t("br.severity")}</Label>
              <Select value={value.severity} onValueChange={(v) => set("severity", v as Severity)}>
                <SelectTrigger id="br-severity" className="w-full" data-testid="severity">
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
            <div className="grid gap-1.5">
              <Label htmlFor="br-priority">{t("br.priority")}</Label>
              <Select value={value.priority} onValueChange={(v) => set("priority", v as Priority)}>
                <SelectTrigger id="br-priority" className="w-full" data-testid="priority">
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
    </div>
  )
}
