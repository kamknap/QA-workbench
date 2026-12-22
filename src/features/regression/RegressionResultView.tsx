import { Download, Link2, ListChecks } from "lucide-react"
import { useState } from "react"
import { Link, useNavigate } from "react-router"
import type { RegressionResult, Risk } from "@shared/tasks.ts"
import { useI18n } from "@/app/providers/language"
import { CopyButton } from "@/components/CopyButton"
import { Panel } from "@/components/ModuleLayout"
import { Button } from "@/components/ui/button"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { RISKS, regressionChecklist, regressionCsv, untestedStory } from "@/lib/regression"
import type { TestCase } from "@/lib/schemas"
import { cn } from "@/lib/utils"

const RISK_TONE: Record<Risk, string> = {
  high: "bg-sev-critical/10 text-sev-critical",
  medium: "bg-warn/15 text-warn",
  low: "bg-secondary text-foreground",
}

export function RiskBadge({ risk }: { risk: Risk }) {
  const { t } = useI18n()
  return (
    <span
      className={cn(
        "shrink-0 rounded-full px-2.5 py-0.5 text-[12px] font-medium whitespace-nowrap",
        RISK_TONE[risk],
      )}
      data-testid="reg-risk"
      data-risk={risk}
    >
      {t(`reg.risk.${risk}`)}
    </span>
  )
}

function download(text: string, fileName: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }))
  const a = document.createElement("a")
  a.href = url
  a.download = fileName
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}

/** A regression run (SPEC 5.10): ranked cases, areas and untested areas. Model text renders as text. */
export function RegressionResultView({
  changeText,
  result,
  lang,
  testCases,
}: {
  changeText: string
  result: RegressionResult
  lang: "en" | "pl"
  testCases: TestCase[]
}) {
  const { t, tp } = useI18n()
  const navigate = useNavigate()
  const [filter, setFilter] = useState<"all" | Risk>("all")
  const byKey = new Map(testCases.map((c) => [c.key, c]))
  const titles = new Map(testCases.map((c) => [c.key, c.title]))
  const visible = result.selected.filter((s) => filter === "all" || s.risk === filter)

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4" data-testid="reg-result">
      <Panel
        surface="raised"
        title={t("reg.selected")}
        actions={
          <span className="text-[12px] text-muted-foreground" data-testid="reg-count">
            {tp("reg.caseCount", result.selected.length)}
          </span>
        }
      >
        <div className="grid gap-3">
          <div className="flex flex-wrap gap-2">
            <CopyButton
              label={t("reg.copyChecklist")}
              getText={() => regressionChecklist(result, titles, changeText, lang)}
              variant="outline"
              data-testid="reg-copy-checklist"
            />
            <Button
              size="sm"
              variant="outline"
              onClick={() => download(regressionCsv(result, titles), "regression.csv")}
              data-testid="reg-download-csv"
            >
              <Download aria-hidden /> CSV
            </Button>
          </div>
          {result.selected.length === 0 ? (
            <p className="text-sm text-muted-foreground" data-testid="reg-none">
              {t("reg.noneSelected")}
            </p>
          ) : (
            <>
              <ToggleGroup
                type="single"
                variant="outline"
                value={filter}
                onValueChange={(v) => v && setFilter(v as "all" | Risk)}
                aria-label={t("reg.riskFilter")}
                className="max-sm:w-full"
                data-testid="reg-risk-filter"
              >
                {(["all", ...RISKS] as const).map((r) => (
                  <ToggleGroupItem
                    key={r}
                    value={r}
                    className="max-sm:flex-1"
                    data-testid={`reg-filter-${r}`}
                  >
                    {r === "all" ? t("reg.all") : t(`reg.risk.${r}`)}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
              <ol className="grid gap-2">
                {visible.map((s) => {
                  const tc = byKey.get(s.testCaseKey)
                  return (
                    <li
                      key={s.testCaseKey}
                      className="grid gap-1 rounded-2xl bg-raised p-3 ring-1 ring-border"
                      data-testid="reg-case"
                      data-key={s.testCaseKey}
                      data-risk={s.risk}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <RiskBadge risk={s.risk} />
                        {tc ? (
                          <Link
                            to={`/test-cases?tc=${tc.id}`}
                            className="min-w-0 flex-1 text-sm font-medium break-words hover:text-primary"
                          >
                            <span className="font-mono text-[12px] text-muted-foreground">
                              {s.testCaseKey}
                            </span>{" "}
                            {tc.title}
                          </Link>
                        ) : (
                          <span className="min-w-0 flex-1 text-sm">
                            <span className="font-mono text-[12px] text-muted-foreground">
                              {s.testCaseKey}
                            </span>{" "}
                            <span className="text-muted-foreground">{t("reg.deletedCase")}</span>
                          </span>
                        )}
                        {s.linked && (
                          <span
                            className="inline-flex items-center gap-1 text-[12px] text-muted-foreground"
                            data-testid="reg-linked"
                          >
                            <Link2 className="size-3.5" aria-hidden /> {t("reg.linked")}
                          </span>
                        )}
                      </div>
                      <p className="text-[13px] break-words text-muted-foreground">{s.rationale}</p>
                    </li>
                  )
                })}
              </ol>
            </>
          )}
        </div>
      </Panel>

      {result.areas.length > 0 && (
        <Panel surface="raised" title={t("reg.areas")}>
          <ul className="grid gap-2" data-testid="reg-areas">
            {result.areas.map((a, i) => (
              <li key={i} className="flex items-start gap-2">
                <RiskBadge risk={a.risk} />
                <span className="min-w-0 text-sm break-words">
                  <span className="font-medium">{a.area}</span>: {a.rationale}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {result.untestedAreas.length > 0 && (
        <Panel surface="raised" title={t("reg.untested")}>
          <ul className="grid gap-3" data-testid="reg-untested">
            {result.untestedAreas.map((u, i) => (
              <li key={i} className="grid gap-1.5" data-testid="reg-untested-item">
                <p className="text-sm break-words">
                  <span className="font-medium">{u.area}</span>: {u.suggestion}
                </p>
                <div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      navigate("/scenarios", { state: { story: untestedStory(u, lang) } })
                    }
                    data-testid="reg-generate-scenarios"
                  >
                    <ListChecks aria-hidden /> {t("reg.generateScenarios")}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  )
}
