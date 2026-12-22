import { Bug } from "lucide-react"
import type { DebugAnalysis, DebugCategory } from "@shared/tasks.ts"
import { useI18n } from "@/app/providers/language"
import { CopyButton } from "@/components/CopyButton"
import { Panel } from "@/components/ModuleLayout"
import { Button } from "@/components/ui/button"
import { CodeView } from "@/features/test-code/CodeView"
import { type DebugInput, evidenceSources } from "@/lib/debug"
import { cn } from "@/lib/utils"

const CATEGORY_TONE: Record<DebugCategory, string> = {
  timing_flaky: "bg-warn/15 text-warn",
  locator: "bg-accent text-accent-foreground",
  test_data: "bg-accent text-accent-foreground",
  environment: "bg-secondary text-foreground",
  product_bug: "bg-sev-critical/10 text-sev-critical",
  test_logic: "bg-warn/15 text-warn",
}

export function CategoryBadge({ category }: { category: DebugCategory }) {
  const { t } = useI18n()
  return (
    <span
      className={cn(
        "shrink-0 rounded-full px-2.5 py-0.5 text-[12px] font-medium whitespace-nowrap",
        CATEGORY_TONE[category],
      )}
      data-testid="debug-category"
      data-category={category}
    >
      {t(`dbg.category.${category}`)}
    </span>
  )
}

/**
 * One diagnosis (SPEC 5.7): category and confidence, explanation, the evidence
 * highlighted in the pasted input, the fix with Copy, how to verify and prevent.
 * Model text is rendered as text, never as HTML.
 */
export function DebugResultView({
  input,
  result,
  onCreateBugReport,
}: {
  input: DebugInput
  result: DebugAnalysis
  onCreateBugReport: () => void
}) {
  const { t } = useI18n()
  const pct = Math.round(result.confidence * 100)
  const sources = evidenceSources(input, result.evidence)

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4" data-testid="debug-result">
      <Panel surface="raised" title={t("dbg.diagnosis")}>
        <div className="grid gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <CategoryBadge category={result.category} />
            <div className="flex min-w-40 flex-1 items-center gap-2">
              <div
                role="meter"
                aria-label={t("dbg.confidence")}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={pct}
                className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary"
                data-testid="debug-confidence"
              >
                <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
              </div>
              <span className="shrink-0 text-[12px] text-muted-foreground">
                {t("dbg.confidenceValue", { pct })}
              </span>
            </div>
          </div>
          <p className="text-sm break-words whitespace-pre-wrap" data-testid="debug-explanation">
            {result.explanation}
          </p>
          {result.category === "product_bug" && (
            <div>
              <Button size="sm" onClick={onCreateBugReport} data-testid="debug-create-bug">
                <Bug aria-hidden /> {t("dbg.createBug")}
              </Button>
            </div>
          )}
        </div>
      </Panel>

      <Panel surface="raised" title={t("dbg.evidence")}>
        <div className="grid gap-3" data-testid="debug-evidence">
          <ul className="grid list-disc gap-1 pl-5 font-mono text-[12.5px]">
            {result.evidence.map((e, i) => (
              <li key={i} className="break-words">
                {e}
              </li>
            ))}
          </ul>
          {sources.map(({ source, segments }) => (
            <figure key={source} className="grid gap-1">
              <figcaption className="text-[12px] font-medium text-muted-foreground">
                {t(`dbg.source.${source}`)}
              </figcaption>
              <pre
                className="max-h-64 overflow-auto rounded-xl bg-field p-3 font-mono text-[12px] whitespace-pre-wrap ring-1 ring-input"
                data-testid={`debug-source-${source}`}
              >
                {segments.map((s, i) =>
                  s.issue === null ? (
                    <span key={i}>{s.text}</span>
                  ) : (
                    <mark key={i} className="rounded bg-warn/25 px-0.5 text-foreground">
                      {s.text}
                    </mark>
                  ),
                )}
              </pre>
            </figure>
          ))}
        </div>
      </Panel>

      <Panel
        surface="raised"
        title={t("dbg.fix")}
        actions={
          <CopyButton
            label={t("code.copyFile")}
            aria-label={t("dbg.copyFix")}
            getText={() => result.fix}
            data-testid="copy-fix"
          />
        }
      >
        {result.fixKind === "code" ? (
          <CodeView code={result.fix} label={t("dbg.fix")} />
        ) : (
          <p className="text-sm break-words whitespace-pre-wrap" data-testid="debug-fix-steps">
            {result.fix}
          </p>
        )}
      </Panel>

      <Panel surface="raised" title={t("dbg.verify")}>
        <p className="text-sm break-words whitespace-pre-wrap" data-testid="debug-verify">
          {result.howToVerify}
        </p>
      </Panel>
      <Panel surface="raised" title={t("dbg.prevention")}>
        <p className="text-sm break-words whitespace-pre-wrap" data-testid="debug-prevention">
          {result.prevention}
        </p>
      </Panel>
    </div>
  )
}
