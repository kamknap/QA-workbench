import { Code2, Search } from "lucide-react"
import { useMemo, useState } from "react"
import { Link, useLocation } from "react-router"
import { CODEGEN_TARGETS, type CodegenTarget, defaultTarget, TARGET_INFO } from "@shared/codegen.ts"
import { MAX_CODEGEN_CASES, MAX_STRUCTURE } from "@shared/tasks.ts"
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { cleanHtml, isHtmlTarget, withRequirements } from "@/lib/codegen"
import { pyIdent } from "@/lib/exporters"
import { callLlm } from "@/lib/llm"
import { useSaveGeneratedCode, useTestCases } from "@/lib/queries"
import type { GeneratedCodeRecord } from "@/lib/schemas"
import { CodeHistory } from "./CodeHistory"
import { CodeResultView } from "./CodeResultView"

/** The generation on screen: a fresh one or one opened from the history. */
interface Shown {
  id: string
  target: CodegenTarget
  files: GeneratedCodeRecord["files"]
  result: GeneratedCodeRecord["result"]
}

/** Examples of the app field, per target (identifiers, not translated). */
const APP_PLACEHOLDERS: Record<CodegenTarget, string> = {
  web: "",
  electron: "C:\\Program Files\\Shop\\Shop.exe",
  windows: "C:\\Program Files\\Shop\\Shop.exe",
  android: "com.example.shop/.MainActivity",
  ios: "com.example.shop",
}

const isUrl = (s: string) => {
  try {
    return ["http:", "https:"].includes(new URL(s).protocol)
  } catch {
    return false
  }
}

export function TestCodePage() {
  const { project, isLoading: projectLoading } = useActiveProject()
  const { lang } = useOutputLanguage()
  const { t } = useI18n()
  const pid = project?.id ?? ""
  const { data: testCases = [] } = useTestCases(pid)
  // "Generate code" in the test case library opens this page with the picked ids.
  const fromLibrary = (useLocation().state as { testCaseIds?: unknown } | null)?.testCaseIds
  const initialIds = Array.isArray(fromLibrary)
    ? fromLibrary.filter((x): x is string => typeof x === "string").slice(0, MAX_CODEGEN_CASES)
    : []
  const [source, setSource] = useState<"saved" | "text">("saved")
  const [picked, setPicked] = useState<string[]>(initialIds)
  const [query, setQuery] = useState("")
  const [scenario, setScenario] = useState("")
  const [html, setHtml] = useState("")
  const [baseUrl, setBaseUrl] = useState("")
  const [app, setApp] = useState("")
  // null = follow the project's platform until the user picks a target.
  const [pickedTarget, setPickedTarget] = useState<CodegenTarget | null>(null)
  const [shown, setShown] = useState<Shown | null>(null)
  const save = useSaveGeneratedCode(pid)

  const target = pickedTarget ?? defaultTarget(project?.platform ?? "web")
  const { platform, framework } = TARGET_INFO[target]
  const htmlInput = isHtmlTarget(target)
  const cleaned = useMemo(
    () => (!html.trim() ? "" : htmlInput ? cleanHtml(html) : html.trim()),
    [html, htmlInput],
  )
  const isWeb = target === "web"
  // HTML and page source XML must contain markup; a pasted URL is a common slip.
  const notMarkup = target !== "windows" && html.trim() !== "" && !/<[a-zA-Z]/.test(html)
  const ids = source === "saved" ? picked.filter((id) => testCases.some((c) => c.id === id)) : []
  const text = source === "text" ? scenario.trim() : ""

  const gen = useGenerate(async (signal: AbortSignal) => {
    const res = await callLlm(
      "codegen.generate",
      pid,
      {
        testCaseIds: ids,
        scenario: text,
        target,
        structure: cleaned,
        baseUrl: isWeb ? baseUrl.trim() : "",
        app: isWeb ? "" : app.trim(),
      },
      lang,
      signal,
    )
    const files = withRequirements(res.data.files, framework)
    const result = { assumptions: res.data.assumptions, locatorWarnings: res.data.locatorWarnings }
    const id = await save.mutateAsync({
      projectId: pid,
      testCaseIds: ids,
      scenarioText: text,
      target,
      platform,
      framework,
      structureText: cleaned,
      files,
      result,
      outputLanguage: lang,
    })
    setShown({ id, target, files, result })
    return res.data
  })

  if (!project) return projectLoading ? null : <NoProjectState />

  const urlOk = !isWeb || baseUrl.trim() === "" || isUrl(baseUrl.trim())
  const canGenerate =
    (ids.length > 0 || text !== "") && cleaned.length <= MAX_STRUCTURE && urlOk && !notMarkup
  const q = query.trim().toLowerCase()
  const visible = q
    ? testCases.filter((c) => c.key.toLowerCase().includes(q) || c.title.toLowerCase().includes(q))
    : testCases
  const keyOf = (id: string) => testCases.find((c) => c.id === id)?.key ?? null
  const toggle = (id: string, on: boolean) =>
    setPicked((p) => (on ? [...p, id].slice(0, MAX_CODEGEN_CASES) : p.filter((x) => x !== id)))

  return (
    <div className="grid gap-4">
      <PageHeader title={t("code.title")} description={t("code.description")} />
      <ModuleLayout
        input={
          <>
            <Panel
              gutter={
                <RunMarker
                  running={gen.state.status === "loading"}
                  runs={gen.runs}
                  onRun={canGenerate && !project.isConfidential ? () => gen.run() : undefined}
                />
              }
            >
              <div className="grid gap-4">
                <ConfidentialNotice />
                <div className="grid gap-1.5">
                  <Label htmlFor="code-target">{t("code.target")}</Label>
                  <Select value={target} onValueChange={(v) => setPickedTarget(v as CodegenTarget)}>
                    <SelectTrigger id="code-target" className="w-full" data-testid="code-target">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CODEGEN_TARGETS.map((x) => (
                        <SelectItem key={x} value={x} data-testid={`code-target-${x}`}>
                          {t(`code.targets.${x}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Tabs value={source} onValueChange={(v) => setSource(v as "saved" | "text")}>
                  <TabsList className="w-full">
                    <TabsTrigger value="saved">{t("code.savedCases")}</TabsTrigger>
                    <TabsTrigger value="text">{t("code.scenarioText")}</TabsTrigger>
                  </TabsList>
                  <TabsContent value="saved" className="mt-2 grid gap-2">
                    {testCases.length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        {t("code.noCases")}{" "}
                        <Link
                          to="/test-cases"
                          className="text-primary underline-offset-2 hover:underline"
                        >
                          {t("nav.testCases")}
                        </Link>
                      </p>
                    ) : (
                      <>
                        <div className="relative">
                          <Search
                            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                            aria-hidden
                          />
                          <Input
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder={t("tcl.searchPlaceholder")}
                            aria-label={t("code.searchCases")}
                            className="pl-9"
                          />
                        </div>
                        <div
                          role="group"
                          aria-label={t("code.savedCases")}
                          className="grid max-h-72 gap-0.5 overflow-y-auto rounded-xl bg-field p-1.5 ring-1 ring-input"
                          data-testid="code-case-picker"
                        >
                          {visible.map((c) => {
                            const on = picked.includes(c.id)
                            const full = !on && picked.length >= MAX_CODEGEN_CASES
                            return (
                              <label
                                key={c.id}
                                className="flex cursor-pointer items-start gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-muted has-disabled:cursor-not-allowed has-disabled:opacity-50"
                              >
                                <Checkbox
                                  checked={on}
                                  disabled={full}
                                  onCheckedChange={(v) => toggle(c.id, v === true)}
                                  className="mt-0.5"
                                  data-testid={`code-pick-${c.key}`}
                                />
                                <span className="mt-px shrink-0 font-mono text-[12px] whitespace-nowrap text-muted-foreground">
                                  {c.key}
                                </span>
                                <span className="min-w-0 break-words">{c.title}</span>
                              </label>
                            )
                          })}
                        </div>
                        <p className="text-[12px] text-muted-foreground" data-testid="code-picked">
                          {t("code.picked", { n: ids.length, max: MAX_CODEGEN_CASES })}
                        </p>
                      </>
                    )}
                  </TabsContent>
                  <TabsContent value="text" className="mt-2 grid gap-1">
                    <Label htmlFor="code-scenario" className="sr-only">
                      {t("code.scenarioText")}
                    </Label>
                    <Textarea
                      id="code-scenario"
                      rows={6}
                      maxLength={8000}
                      value={scenario}
                      onChange={(e) => setScenario(e.target.value)}
                      placeholder={t("code.scenarioPlaceholder")}
                      data-testid="code-scenario"
                    />
                  </TabsContent>
                </Tabs>

                <div className="grid gap-1.5">
                  <Label htmlFor="code-html">{t(`code.structure.${target}`)}</Label>
                  <Textarea
                    id="code-html"
                    rows={6}
                    value={html}
                    onChange={(e) => setHtml(e.target.value)}
                    placeholder={t(`code.structurePlaceholder.${target}`)}
                    className="max-h-60 overflow-y-auto font-mono text-[12px]"
                    aria-describedby="code-html-hint"
                    aria-invalid={notMarkup || cleaned.length > MAX_STRUCTURE}
                    data-testid="code-html"
                  />
                  <p
                    id="code-html-hint"
                    className={
                      cleaned.length > MAX_STRUCTURE || notMarkup
                        ? "text-[12px] text-destructive"
                        : "text-[12px] text-muted-foreground"
                    }
                    data-testid="code-html-hint"
                  >
                    {notMarkup
                      ? t(htmlInput ? "code.notHtml" : "code.notXml")
                      : !html.trim()
                        ? t("code.htmlHint")
                        : htmlInput
                          ? t("code.htmlCleaned", {
                              sent: cleaned.length,
                              pasted: html.length,
                              max: MAX_STRUCTURE,
                            })
                          : t("code.structureCount", { sent: cleaned.length, max: MAX_STRUCTURE })}
                  </p>
                </div>

                {isWeb ? (
                  <div className="grid gap-1.5">
                    <Label htmlFor="code-base-url">{t("code.baseUrl")}</Label>
                    <Input
                      id="code-base-url"
                      type="url"
                      inputMode="url"
                      value={baseUrl}
                      onChange={(e) => setBaseUrl(e.target.value)}
                      placeholder="https://staging.example.com"
                      aria-invalid={!urlOk}
                      data-testid="code-base-url"
                    />
                    {!urlOk && (
                      <p className="text-[12px] text-destructive">{t("code.baseUrlInvalid")}</p>
                    )}
                  </div>
                ) : (
                  <div className="grid gap-1.5">
                    <Label htmlFor="code-app">{t(`code.app.${target}`)}</Label>
                    <Input
                      id="code-app"
                      maxLength={500}
                      value={app}
                      onChange={(e) => setApp(e.target.value)}
                      placeholder={APP_PLACEHOLDERS[target]}
                      className="font-mono text-[13px]"
                      data-testid="code-app"
                    />
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <OutputLanguagePicker />
                  <AiActionButton
                    onClick={() => gen.run()}
                    disabled={!canGenerate || gen.state.status === "loading"}
                    data-testid="code-generate"
                  >
                    {t("code.generate")}
                  </AiActionButton>
                </div>
              </div>
            </Panel>
            <CodeHistory
              projectId={project.id}
              activeId={shown?.id ?? null}
              keyOf={keyOf}
              onOpen={(r) =>
                setShown({ id: r.id, target: r.target, files: r.files, result: r.result })
              }
              onDeleted={(id) => shown?.id === id && setShown(null)}
            />
          </>
        }
        output={
          <>
            {gen.state.status === "loading" && (
              <GeneratingState label={t("code.generating")} onCancel={gen.cancel} />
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
              <EmptyState icon={<Code2 />} title={t("code.emptyTitle")} data-testid="code-empty">
                {t("code.emptyBody")}
              </EmptyState>
            )}
            {gen.state.status !== "loading" && shown && (
              <CodeResultView
                key={shown.id}
                files={shown.files}
                assumptions={shown.result.assumptions}
                locatorWarnings={shown.result.locatorWarnings}
                target={shown.target}
                zipName={`${pyIdent(project.name, 40)}_tests`}
              />
            )}
          </>
        }
      />
    </div>
  )
}
