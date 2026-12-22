import { FileUp, Webhook } from "lucide-react"
import { useDeferredValue, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import { type ApiSuiteResult, MAX_API_OPERATIONS } from "@shared/tasks.ts"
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
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { parseCurl, parseOpenApi, type SourceKind } from "@/lib/api-spec"
import { callLlm } from "@/lib/llm"
import { useSaveApiSuite } from "@/lib/queries"
import type { ApiSuiteRecord, SavedApiOperation } from "@/lib/schemas"
import { ApiHistory } from "./ApiHistory"
import { ApiResultView } from "./ApiResultView"
import { OperationPicker } from "./OperationPicker"

/** Largest source the page reads (a big OpenAPI file is still parsed in the browser). */
const MAX_SOURCE = 2_000_000

/** The suite on screen: a fresh one or one opened from the history. */
export interface ShownSuite {
  id: string
  title: string
  baseUrl: string
  operations: SavedApiOperation[]
  result: ApiSuiteResult
  lang: "en" | "pl"
}

export function ApiPage() {
  const { project, isLoading: projectLoading } = useActiveProject()
  const { lang } = useOutputLanguage()
  const { t } = useI18n()
  const pid = project?.id ?? ""
  const [kind, setKind] = useState<SourceKind>("openapi")
  const [texts, setTexts] = useState<Record<SourceKind, string>>({ openapi: "", curl: "" })
  const [baseUrlEdit, setBaseUrlEdit] = useState<string | null>(null)
  const [selected, setSelected] = useState<string[]>([])
  const [focus, setFocus] = useState("")
  const [shown, setShown] = useState<ShownSuite | null>(null)
  const save = useSaveApiSuite(pid)
  const fileRef = useRef<HTMLInputElement>(null)

  const text = texts[kind]
  const deferred = useDeferredValue(text)
  const tooBig = deferred.length > MAX_SOURCE
  const parsed = useMemo(
    () =>
      deferred.trim() === "" || tooBig
        ? null
        : kind === "openapi"
          ? parseOpenApi(deferred)
          : parseCurl(deferred),
    [deferred, kind, tooBig],
  )
  const operations = parsed?.ok ? parsed.operations : []
  const picked = operations.filter((o) => selected.includes(o.id))
  const baseUrl = baseUrlEdit ?? (parsed?.ok ? parsed.baseUrl : "")

  const gen = useGenerate(async (signal: AbortSignal) => {
    if (!parsed?.ok) throw new Error(t("api.parse.empty"))
    const res = await callLlm(
      "api.generate",
      pid,
      {
        sourceKind: parsed.kind,
        baseUrl: baseUrl.trim(),
        operations: picked.map((o) => ({
          method: o.method,
          path: o.path,
          summary: o.summary,
          details: o.details,
        })),
        focus: focus.trim(),
      },
      lang,
      signal,
    )
    const saved: SavedApiOperation[] = picked.map((o) => ({
      id: o.id,
      method: o.method,
      path: o.path,
      summary: o.summary,
      statuses: o.statuses,
      secured: o.secured,
    }))
    const title = parsed.title || t("api.untitled", { first: picked[0]!.id })
    const record: Omit<ApiSuiteRecord, "id" | "createdAt"> = {
      projectId: pid,
      sourceKind: parsed.kind,
      sourceText: parsed.safeText,
      title,
      baseUrl: baseUrl.trim(),
      operations: saved,
      result: res.data,
      outputLanguage: lang,
    }
    const id = await save.mutateAsync(record)
    setShown({ id, title, baseUrl: record.baseUrl, operations: saved, result: res.data, lang })
    return res.data
  })

  if (!project) return projectLoading ? null : <NoProjectState />

  const canGenerate =
    picked.length > 0 &&
    picked.length <= MAX_API_OPERATIONS &&
    !project.isConfidential &&
    gen.state.status !== "loading"

  const setText = (v: string) => setTexts((prev) => ({ ...prev, [kind]: v }))

  const onFile = async (file: File | undefined) => {
    if (!file) return
    if (file.size > MAX_SOURCE) {
      toast.error(t("api.fileTooBig"))
      return
    }
    setText(await file.text())
    setBaseUrlEdit(null)
  }

  const open = (r: ApiSuiteRecord) =>
    setShown({
      id: r.id,
      title: r.title,
      baseUrl: r.baseUrl,
      operations: r.operations,
      result: r.result,
      lang: r.outputLanguage,
    })

  return (
    <div className="grid gap-4">
      <PageHeader title={t("api.title")} description={t("api.description")} />
      <ModuleLayout
        input={
          <>
            <Panel
              gutter={
                <RunMarker
                  running={gen.state.status === "loading"}
                  runs={gen.runs}
                  onRun={canGenerate ? () => gen.run() : undefined}
                />
              }
            >
              <div className="grid gap-4">
                <ConfidentialNotice />
                <div className="grid gap-1.5">
                  <span className="text-sm font-medium" id="api-source-kind-label">
                    {t("api.sourceKind")}
                  </span>
                  <ToggleGroup
                    type="single"
                    variant="outline"
                    value={kind}
                    onValueChange={(v) => {
                      if (!v) return
                      setKind(v as SourceKind)
                      setSelected([])
                      setBaseUrlEdit(null)
                    }}
                    aria-labelledby="api-source-kind-label"
                    className="w-full"
                    data-testid="api-source-kind"
                  >
                    <ToggleGroupItem
                      value="openapi"
                      className="flex-1"
                      data-testid="api-source-openapi"
                    >
                      {t("api.kind.openapi")}
                    </ToggleGroupItem>
                    <ToggleGroupItem value="curl" className="flex-1" data-testid="api-source-curl">
                      {t("api.kind.curl")}
                    </ToggleGroupItem>
                  </ToggleGroup>
                </div>
                <div className="grid gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="api-source">{t(`api.source.${kind}`)}</Label>
                    {kind === "openapi" && (
                      <>
                        <input
                          ref={fileRef}
                          type="file"
                          accept=".json,.yaml,.yml,application/json,application/yaml,text/yaml"
                          className="sr-only"
                          tabIndex={-1}
                          aria-hidden
                          onChange={(e) => {
                            void onFile(e.target.files?.[0])
                            e.target.value = ""
                          }}
                          data-testid="api-file-input"
                        />
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => fileRef.current?.click()}
                          data-testid="api-file"
                        >
                          <FileUp aria-hidden /> {t("api.openFile")}
                        </Button>
                      </>
                    )}
                  </div>
                  <Textarea
                    id="api-source"
                    rows={8}
                    value={text}
                    onChange={(e) => {
                      setText(e.target.value)
                      setBaseUrlEdit(null)
                    }}
                    placeholder={t(`api.sourcePlaceholder.${kind}`)}
                    spellCheck={false}
                    wrap="off"
                    aria-invalid={tooBig || (parsed !== null && !parsed.ok)}
                    aria-describedby="api-parse-status"
                    className="max-h-60 overflow-y-auto font-mono text-[12px]"
                    data-testid="api-source"
                  />
                  <ParseStatus parsed={parsed} tooBig={tooBig} />
                </div>
                {operations.length > 0 && (
                  <>
                    <div className="grid gap-1.5">
                      <Label htmlFor="api-base-url">{t("api.baseUrl")}</Label>
                      <Input
                        id="api-base-url"
                        value={baseUrl}
                        onChange={(e) => setBaseUrlEdit(e.target.value)}
                        placeholder="https://api.example.com"
                        maxLength={500}
                        data-testid="api-base-url"
                      />
                    </div>
                    <OperationPicker
                      operations={operations}
                      selected={selected}
                      onChange={setSelected}
                    />
                    <div className="grid gap-1.5">
                      <Label htmlFor="api-focus">{t("api.focus")}</Label>
                      <Textarea
                        id="api-focus"
                        rows={2}
                        value={focus}
                        onChange={(e) => setFocus(e.target.value)}
                        maxLength={1000}
                        placeholder={t("api.focusPlaceholder")}
                        data-testid="api-focus"
                      />
                    </div>
                  </>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <OutputLanguagePicker />
                  <AiActionButton
                    onClick={() => gen.run()}
                    disabled={!canGenerate}
                    data-testid="api-generate"
                  >
                    {t("api.generate")}
                  </AiActionButton>
                </div>
              </div>
            </Panel>
            <ApiHistory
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
              <GeneratingState label={t("api.generating")} onCancel={gen.cancel} />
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
              <EmptyState icon={<Webhook />} title={t("api.emptyTitle")} data-testid="api-empty">
                {t("api.emptyBody")}
              </EmptyState>
            )}
            {gen.state.status !== "loading" && shown && (
              <ApiResultView key={shown.id} suite={shown} projectId={project.id} />
            )}
          </>
        }
      />
    </div>
  )
}

function ParseStatus({
  parsed,
  tooBig,
}: {
  parsed: ReturnType<typeof parseOpenApi> | null
  tooBig: boolean
}) {
  const { t, tp } = useI18n()
  if (tooBig) {
    return (
      <p
        id="api-parse-status"
        className="text-[12px] text-destructive"
        data-testid="api-parse-error"
      >
        {t("api.fileTooBig")}
      </p>
    )
  }
  if (!parsed) return <p id="api-parse-status" className="sr-only" />
  if (!parsed.ok) {
    return (
      <p
        id="api-parse-status"
        role="alert"
        className="text-[12px] break-words text-destructive"
        data-testid="api-parse-error"
      >
        {t(`api.parse.${parsed.error}`)}
        {parsed.detail && <span className="block font-mono">{parsed.detail}</span>}
      </p>
    )
  }
  return (
    <p
      id="api-parse-status"
      className="text-[12px] text-muted-foreground"
      data-testid="api-parsed"
      aria-live="polite"
    >
      {parsed.title && <span className="font-medium text-foreground">{parsed.title} · </span>}
      {tp("api.operationsFound", parsed.operations.length)}
      {parsed.masked > 0 && (
        <span className="block text-warn" data-testid="api-masked">
          {tp("api.masked", parsed.masked)}
        </span>
      )}
    </p>
  )
}
