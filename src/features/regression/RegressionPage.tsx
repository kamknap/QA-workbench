import { Search, Target } from "lucide-react"
import { useState } from "react"
import { Link } from "react-router"
import { MAX_CHANGE_TEXT, MAX_REGRESSION_CASES, type RegressionResult } from "@shared/tasks.ts"
import { useActiveProject } from "@/app/providers/active-project"
import { useI18n, useOutputLanguage } from "@/app/providers/language"
import { AiActionButton } from "@/components/AiActionButton"
import { ConfidentialNotice } from "@/components/ConfidentialNotice"
import { GenerateError, GeneratingState } from "@/components/GeneratingState"
import { EmptyState, ModuleLayout, PageHeader, Panel, RunMarker } from "@/components/ModuleLayout"
import { NoProjectState } from "@/components/NoProjectState"
import { OutputLanguagePicker } from "@/components/OutputLanguagePicker"
import { useGenerate } from "@/components/useGenerate"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { callLlm } from "@/lib/llm"
import { useRequirements, useSaveRegressionRun, useTestCases } from "@/lib/queries"
import type { RegressionRunRecord } from "@/lib/schemas"
import { RegressionHistory } from "./RegressionHistory"
import { RegressionResultView } from "./RegressionResultView"

interface Shown {
  id: string
  changeText: string
  result: RegressionResult
  lang: "en" | "pl"
}

export function RegressionPage() {
  const { project, isLoading: projectLoading } = useActiveProject()
  const { lang } = useOutputLanguage()
  const { t, tp } = useI18n()
  const pid = project?.id ?? ""
  const { data: testCases = [], isLoading: casesLoading } = useTestCases(pid)
  const { data: requirements = [] } = useRequirements(pid)
  const [change, setChange] = useState("")
  const [reqIds, setReqIds] = useState<string[]>([])
  const [reqQuery, setReqQuery] = useState("")
  const [shown, setShown] = useState<Shown | null>(null)
  const save = useSaveRegressionRun(pid)

  const gen = useGenerate(async (signal: AbortSignal) => {
    const changeText = change.trim()
    const res = await callLlm(
      "regression.select",
      pid,
      { changeText, requirementIds: reqIds },
      lang,
      signal,
    )
    const id = await save.mutateAsync({
      projectId: pid,
      changeText,
      requirementIds: reqIds,
      result: res.data,
      outputLanguage: lang,
    })
    setShown({ id, changeText, result: res.data, lang })
    return res.data
  })

  if (!project) return projectLoading ? null : <NoProjectState />

  const tooLong = change.trim().length > MAX_CHANGE_TEXT
  const noCases = !casesLoading && testCases.length === 0
  const canRun =
    change.trim() !== "" &&
    !tooLong &&
    !noCases &&
    !project.isConfidential &&
    gen.state.status !== "loading"
  const q = reqQuery.trim().toLowerCase()
  const visibleReqs = q
    ? requirements.filter((r) => `${r.key} ${r.title}`.toLowerCase().includes(q))
    : requirements

  const open = (r: RegressionRunRecord) => {
    setChange(r.changeText)
    setReqIds(r.requirementIds.filter((id) => requirements.some((x) => x.id === id)))
    setShown({ id: r.id, changeText: r.changeText, result: r.result, lang: r.outputLanguage })
  }

  return (
    <div className="grid gap-4">
      <PageHeader title={t("reg.title")} description={t("reg.description")} />
      <ModuleLayout
        input={
          <>
            <Panel
              gutter={
                <RunMarker
                  running={gen.state.status === "loading"}
                  runs={gen.runs}
                  onRun={canRun ? () => gen.run() : undefined}
                />
              }
            >
              <div className="grid gap-4">
                <ConfidentialNotice />
                <div className="grid gap-1.5">
                  <Label htmlFor="reg-change">{t("reg.change")}</Label>
                  <Textarea
                    id="reg-change"
                    rows={8}
                    value={change}
                    onChange={(e) => setChange(e.target.value)}
                    placeholder={t("reg.changePlaceholder")}
                    aria-invalid={tooLong}
                    aria-describedby="reg-change-help"
                    className="max-h-72 overflow-y-auto"
                    data-testid="reg-change"
                  />
                  <p
                    id="reg-change-help"
                    className={
                      tooLong ? "text-[12px] text-destructive" : "text-[12px] text-muted-foreground"
                    }
                  >
                    {t("reg.changeCount", { n: change.trim().length, max: MAX_CHANGE_TEXT })}
                  </p>
                </div>
                {requirements.length > 0 && (
                  <fieldset className="grid gap-2" data-testid="reg-requirements">
                    <legend className="mb-1.5 text-sm font-medium">{t("reg.requirements")}</legend>
                    <p className="text-[12px] text-muted-foreground">{t("reg.requirementsHelp")}</p>
                    {requirements.length > 8 && (
                      <div className="relative">
                        <Search
                          className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
                          aria-hidden
                        />
                        <Input
                          value={reqQuery}
                          onChange={(e) => setReqQuery(e.target.value)}
                          placeholder={t("reg.filterRequirements")}
                          aria-label={t("reg.filterRequirements")}
                          className="pl-8"
                          data-testid="reg-req-filter"
                        />
                      </div>
                    )}
                    <ul className="grid max-h-52 overflow-y-auto rounded-xl ring-1 ring-input">
                      {visibleReqs.map((r) => (
                        <li
                          key={r.id}
                          className="border-b px-3 py-2 last:border-b-0"
                          data-testid="reg-req"
                        >
                          <label className="flex cursor-pointer items-start gap-2.5 text-[13px]">
                            <Checkbox
                              checked={reqIds.includes(r.id)}
                              disabled={!reqIds.includes(r.id) && reqIds.length >= 20}
                              onCheckedChange={(v) =>
                                setReqIds(
                                  v === true ? [...reqIds, r.id] : reqIds.filter((x) => x !== r.id),
                                )
                              }
                              className="mt-0.5"
                            />
                            <span className="min-w-0">
                              <span className="font-mono text-[12px] text-muted-foreground">
                                {r.key}
                              </span>{" "}
                              {r.title}
                            </span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  </fieldset>
                )}
                <p className="text-[12px] text-muted-foreground" data-testid="reg-library">
                  {noCases ? (
                    <>
                      {t("reg.noCases")}{" "}
                      <Link to="/scenarios" className="text-primary underline">
                        {t("reg.toScenarios")}
                      </Link>
                    </>
                  ) : testCases.length > MAX_REGRESSION_CASES ? (
                    t("reg.libraryCapped", { count: testCases.length, max: MAX_REGRESSION_CASES })
                  ) : (
                    tp("reg.library", testCases.length)
                  )}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <OutputLanguagePicker />
                  <AiActionButton
                    onClick={() => gen.run()}
                    disabled={!canRun}
                    data-testid="reg-run"
                  >
                    {t("reg.run")}
                  </AiActionButton>
                </div>
              </div>
            </Panel>
            <RegressionHistory
              projectId={project.id}
              activeId={shown?.id ?? null}
              onOpen={open}
              onDeleted={(id) => shown?.id === id && setShown(null)}
            />
          </>
        }
        output={
          <>
            {gen.state.status === "loading" && (
              <GeneratingState label={t("reg.running")} onCancel={gen.cancel} />
            )}
            {gen.state.status === "error" && (
              <GenerateError
                message={gen.state.message}
                code={gen.state.code}
                limit={gen.state.limit}
                onRetry={() => gen.run()}
              />
            )}
            {gen.state.status !== "loading" && !shown && (
              <EmptyState icon={<Target />} title={t("reg.emptyTitle")} data-testid="reg-empty">
                {t("reg.emptyBody")}
              </EmptyState>
            )}
            {gen.state.status !== "loading" && shown && (
              <RegressionResultView
                key={shown.id}
                changeText={shown.changeText}
                result={shown.result}
                lang={shown.lang}
                testCases={testCases}
              />
            )}
          </>
        }
      />
    </div>
  )
}
