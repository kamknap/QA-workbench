import { ClipboardCheck, ListChecks, Save, TextQuote } from "lucide-react"
import { useState } from "react"
import type { RequirementReview, ReviewIssueType } from "@shared/tasks.ts"
import { useI18n } from "@/app/providers/language"
import { CopyButton } from "@/components/CopyButton"
import { Panel } from "@/components/ModuleLayout"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import type { Lang } from "@/i18n/core"
import { criterionText, highlightSegments, questionsText } from "@/lib/review"
import { cn } from "@/lib/utils"

const ISSUE_TONE: Record<ReviewIssueType, string> = {
  ambiguity: "bg-warn/15 text-warn",
  missing_acceptance_criteria: "bg-sev-critical/10 text-sev-critical",
  contradiction: "bg-sev-critical/10 text-sev-critical",
  untestable: "bg-sev-critical/10 text-sev-critical",
  missing_non_functional: "bg-accent text-accent-foreground",
  unhandled_edge_case: "bg-accent text-accent-foreground",
}

export function ScoreBadge({ score, className }: { score: number; className?: string }) {
  const { t } = useI18n()
  return (
    <span
      title={t("rev.scoreTitle", { score })}
      className={cn(
        "shrink-0 rounded-md border px-1.5 py-px font-mono text-[12px] font-medium whitespace-nowrap",
        score <= 2
          ? "border-sev-critical/40 text-sev-critical"
          : score === 3
            ? "border-warn/50 text-warn"
            : "border-ok/50 text-ok",
        className,
      )}
      data-testid="score-badge"
    >
      {score}/5
    </span>
  )
}

/**
 * One review result (SPEC 5.5): score, the text with quotes highlighted, the
 * issues and the suggested acceptance criteria with the actions on them.
 */
export function ReviewResultView({
  text,
  result,
  lang,
  saved,
  busy,
  onSaveAsRequirement,
  onAddCriteria,
  onGenerateScenarios,
}: {
  text: string
  result: RequirementReview
  lang: Lang
  /** The key of the reviewed saved requirement, or null for pasted text. */
  saved: string | null
  busy: boolean
  onSaveAsRequirement: (criteria: number[]) => void
  onAddCriteria: (criteria: number[]) => void
  onGenerateScenarios: () => void
}) {
  const { t, tp } = useI18n()
  const [picked, setPicked] = useState<number[]>(() =>
    result.suggestedAcceptanceCriteria.map((_, i) => i),
  )
  const [active, setActive] = useState<number | null>(null)
  const segments = highlightSegments(text, result.issues)
  const focus = (i: number) => {
    setActive(i)
    document.getElementById(`quote-${i}`)?.scrollIntoView({ block: "center", behavior: "smooth" })
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4" data-testid="review-result">
      <Panel surface="raised">
        <div className="flex items-start gap-4">
          <div
            className={cn(
              "grid size-14 shrink-0 place-items-center rounded-2xl font-mono text-xl font-semibold",
              result.testabilityScore <= 2
                ? "bg-sev-critical/10 text-sev-critical"
                : result.testabilityScore === 3
                  ? "bg-warn/15 text-warn"
                  : "bg-ok/10 text-ok",
            )}
            data-testid="testability-score"
          >
            {result.testabilityScore}/5
          </div>
          <div className="grid gap-1">
            <p className="font-semibold">{t("rev.testability")}</p>
            <p className="text-sm text-muted-foreground" data-testid="testability-justification">
              {result.testabilityJustification}
            </p>
          </div>
        </div>
      </Panel>

      <Panel surface="raised" title={t("rev.reviewedText")}>
        <p className="text-sm leading-relaxed whitespace-pre-wrap" data-testid="reviewed-text">
          {segments.map((s, i) =>
            s.issue === null ? (
              <span key={i}>{s.text}</span>
            ) : (
              <mark
                key={i}
                id={`quote-${s.issue}`}
                className={cn(
                  "rounded bg-warn/25 px-0.5 text-foreground",
                  active === s.issue && "ring-2 ring-warn",
                )}
                data-testid="quote-mark"
              >
                {s.text}
                <sup className="ml-0.5 font-mono text-[10px] text-muted-foreground">
                  {s.issue + 1}
                </sup>
              </mark>
            ),
          )}
        </p>
      </Panel>

      <Panel
        surface="raised"
        title={tp("rev.issues", result.issues.length)}
        actions={
          result.issues.length > 0 && (
            <CopyButton
              label={t("rev.copyQuestions")}
              getText={() => questionsText(result.issues)}
              data-testid="copy-questions"
            />
          )
        }
      >
        {result.issues.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("rev.noIssues")}</p>
        ) : (
          <ol className="grid grid-cols-[minmax(0,1fr)] gap-3" data-testid="review-issues">
            {result.issues.map((issue, i) => (
              <li
                key={i}
                className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1.5 rounded-xl border p-3 break-words"
                data-testid="review-issue"
                data-type={issue.type}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[12px] text-muted-foreground">{i + 1}</span>
                  <span
                    className={cn(
                      "rounded-md px-1.5 py-px text-[12px] font-medium",
                      ISSUE_TONE[issue.type],
                    )}
                  >
                    {t(`rev.type.${issue.type}`)}
                  </span>
                  {issue.quote && (
                    <button
                      type="button"
                      onClick={() => focus(i)}
                      className="flex max-w-full min-w-0 items-center gap-1 text-left text-[13px] text-muted-foreground hover:text-foreground"
                      aria-label={t("rev.showQuote", { n: i + 1 })}
                    >
                      <TextQuote className="size-3.5 shrink-0" aria-hidden />
                      <span className="truncate italic">“{issue.quote}”</span>
                    </button>
                  )}
                </div>
                <p className="text-sm">{issue.explanation}</p>
                <p className="text-sm">
                  <span className="text-muted-foreground">{t("rev.question")}: </span>
                  <span lang={lang}>{issue.questionForClient}</span>
                </p>
              </li>
            ))}
          </ol>
        )}
      </Panel>

      <Panel surface="raised" title={t("rev.criteria")}>
        <ul className="grid gap-1.5" data-testid="review-criteria">
          {result.suggestedAcceptanceCriteria.map((c, i) => (
            <li key={i}>
              <label className="flex cursor-pointer items-start gap-2 rounded-lg px-1 py-1 text-sm hover:bg-muted">
                <Checkbox
                  checked={picked.includes(i)}
                  onCheckedChange={(v) =>
                    setPicked((p) =>
                      v ? [...p, i].sort((a, b) => a - b) : p.filter((x) => x !== i),
                    )
                  }
                  className="mt-0.5"
                  data-testid={`criterion-${i + 1}`}
                />
                <span>{criterionText(c, lang)}</span>
              </label>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex flex-wrap gap-2">
          {saved ? (
            <Button
              size="sm"
              disabled={busy || picked.length === 0}
              onClick={() => onAddCriteria(picked)}
              data-testid="add-criteria"
            >
              <ClipboardCheck /> {t("rev.addCriteria", { key: saved })}
            </Button>
          ) : (
            <Button
              size="sm"
              disabled={busy}
              onClick={() => onSaveAsRequirement(picked)}
              data-testid="save-as-requirement"
            >
              <Save /> {t("rev.saveAsRequirement")}
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={onGenerateScenarios}
            data-testid="generate-scenarios-from-review"
          >
            <ListChecks /> {t("rev.generateScenarios")}
          </Button>
        </div>
      </Panel>
    </div>
  )
}
