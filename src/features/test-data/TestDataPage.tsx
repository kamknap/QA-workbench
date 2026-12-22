import { Database, ListRestart } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { useActiveProject } from "@/app/providers/active-project"
import { useI18n, useOutputLanguage } from "@/app/providers/language"
import { AiActionButton } from "@/components/AiActionButton"
import { ConfidentialNotice } from "@/components/ConfidentialNotice"
import { GenerateError, GeneratingState } from "@/components/GeneratingState"
import { EmptyState, ModuleLayout, PageHeader, Panel, RunMarker } from "@/components/ModuleLayout"
import { NoProjectState } from "@/components/NoProjectState"
import { OutputLanguagePicker } from "@/components/OutputLanguagePicker"
import { useGenerate } from "@/components/useGenerate"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { callLlm } from "@/lib/llm"
import { useSaveTestDataSet } from "@/lib/queries"
import type { TestDataSetRecord } from "@/lib/schemas"
import {
  buildSets,
  codeOnlyRows,
  type DataRow,
  type DataSets,
  type FieldDef,
  type FieldProblem,
  fieldProblems,
  MAX_VALID_ROWS,
  unmetFields,
} from "@/lib/testdata"
import { DataSetView } from "./DataSetView"
import { FieldEditor } from "./FieldEditor"
import { defaultFields, type FieldForm, fromFieldDef, toFieldDef } from "./fieldForm"
import { TestDataHistory } from "./TestDataHistory"

interface Shown {
  id: string
  fields: FieldDef[]
  sets: DataSets
  notes: string[]
  aiUsed: boolean
}

export function TestDataPage() {
  const { project, isLoading: projectLoading } = useActiveProject()
  const { lang } = useOutputLanguage()
  const { t } = useI18n()
  const pid = project?.id ?? ""
  const [fields, setFields] = useState<FieldForm[]>(defaultFields)
  const [purpose, setPurpose] = useState("")
  const [countText, setCountText] = useState("10")
  const [shown, setShown] = useState<Shown | null>(null)
  const [savingCode, setSavingCode] = useState(false)
  const save = useSaveTestDataSet(pid)

  const defs = fields.map(toFieldDef)
  const problems = new Map<number, FieldProblem[]>()
  for (const p of fieldProblems(defs))
    problems.set(p.index, [...(problems.get(p.index) ?? []), p.problem])
  const count = /^\d+$/.test(countText) ? Number(countText) : 0
  const countOk = count >= 1 && count <= MAX_VALID_ROWS
  const ready = problems.size === 0 && countOk

  const persist = async (rows: DataRow[], notes: string[], aiUsed: boolean) => {
    const sets = buildSets(defs, rows)
    const id = await save.mutateAsync({
      projectId: pid,
      fields: defs,
      purpose: purpose.trim(),
      validRows: sets.valid,
      boundaryRows: sets.boundary,
      invalidRows: sets.invalid,
      notes,
      aiUsed,
      outputLanguage: lang,
    })
    setShown({ id, fields: defs, sets, notes, aiUsed })
  }

  const gen = useGenerate(async (signal: AbortSignal) => {
    const res = await callLlm(
      "testdata.generate",
      pid,
      { fields: defs, purpose: purpose.trim(), count },
      lang,
      signal,
    )
    await persist(res.data.rows, res.data.notes, true)
    return res.data
  })

  if (!project) return projectLoading ? null : <NoProjectState />
  const confidential = project.isConfidential
  const unmet = confidential ? unmetFields(defs) : []

  const generateWithoutAi = async () => {
    setSavingCode(true)
    try {
      await persist(codeOnlyRows(defs, count), [], false)
    } catch (e) {
      toast.error(t("common.errorWith", { error: e instanceof Error ? e.message : String(e) }))
    } finally {
      setSavingCode(false)
    }
  }

  const open = (r: TestDataSetRecord) => {
    setFields(r.fields.map(fromFieldDef))
    setPurpose(r.purpose)
    setShown({
      id: r.id,
      fields: r.fields,
      sets: { valid: r.validRows, boundary: r.boundaryRows, invalid: r.invalidRows },
      notes: r.notes,
      aiUsed: r.aiUsed,
    })
  }

  return (
    <div className="grid gap-4">
      <PageHeader title={t("td.title")} description={t("td.description")} />
      <ModuleLayout
        input={
          <>
            <Panel
              gutter={
                <RunMarker
                  running={gen.state.status === "loading"}
                  runs={gen.runs}
                  onRun={ready && !confidential ? () => gen.run() : undefined}
                />
              }
            >
              <div className="grid gap-4">
                <ConfidentialNotice />
                <FieldEditor fields={fields} onChange={setFields} problems={problems} />
                <div className="grid gap-1.5">
                  <Label htmlFor="td-purpose">{t("td.purpose")}</Label>
                  <Textarea
                    id="td-purpose"
                    rows={2}
                    value={purpose}
                    onChange={(e) => setPurpose(e.target.value)}
                    maxLength={500}
                    placeholder={t("td.purposePlaceholder")}
                    disabled={confidential}
                    data-testid="td-purpose"
                  />
                </div>
                <div className="grid w-40 gap-1.5">
                  <Label htmlFor="td-count">{t("td.count")}</Label>
                  <Input
                    id="td-count"
                    type="number"
                    min={1}
                    max={MAX_VALID_ROWS}
                    value={countText}
                    onChange={(e) => setCountText(e.target.value)}
                    aria-invalid={!countOk}
                    aria-describedby="td-count-help"
                    data-testid="td-count"
                  />
                  <p
                    id="td-count-help"
                    className={
                      countOk ? "text-[12px] text-muted-foreground" : "text-[12px] text-destructive"
                    }
                  >
                    {t("td.countHelp", { max: MAX_VALID_ROWS })}
                  </p>
                </div>
                {unmet.length > 0 && (
                  <p className="text-[12px] text-warn" data-testid="td-unmet">
                    {t("td.unmet", { fields: unmet.join(", ") })}
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {!confidential && <OutputLanguagePicker />}
                  {confidential ? (
                    <Button
                      onClick={() => void generateWithoutAi()}
                      disabled={!ready || savingCode}
                      className="ml-auto"
                      data-testid="td-generate-code"
                    >
                      <ListRestart aria-hidden /> {t("td.generateCode")}
                    </Button>
                  ) : (
                    <AiActionButton
                      onClick={() => gen.run()}
                      disabled={!ready || gen.state.status === "loading"}
                      data-testid="td-generate"
                    >
                      {t("td.generate")}
                    </AiActionButton>
                  )}
                </div>
              </div>
            </Panel>
            <TestDataHistory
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
              <GeneratingState label={t("td.generating")} onCancel={gen.cancel} />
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
              <EmptyState icon={<Database />} title={t("td.emptyTitle")} data-testid="td-empty">
                {t("td.emptyBody")}
              </EmptyState>
            )}
            {gen.state.status !== "loading" && shown && (
              <DataSetView
                key={shown.id}
                fields={shown.fields}
                sets={shown.sets}
                notes={shown.notes}
                aiUsed={shown.aiUsed}
              />
            )}
          </>
        }
      />
    </div>
  )
}
