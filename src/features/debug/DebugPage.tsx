import { ImagePlus, Stethoscope } from "lucide-react"
import { useRef, useState } from "react"
import { useLocation, useNavigate } from "react-router"
import { toast } from "sonner"
import {
  type DebugAnalysis,
  MAX_DEBUG_CODE,
  MAX_DEBUG_ERROR,
  MAX_DEBUG_LOGS,
} from "@shared/tasks.ts"
import { useActiveProject } from "@/app/providers/active-project"
import { useI18n, useOutputLanguage } from "@/app/providers/language"
import { AiActionButton } from "@/components/AiActionButton"
import { ConfidentialNotice } from "@/components/ConfidentialNotice"
import { GenerateError, GeneratingState } from "@/components/GeneratingState"
import { EmptyState, ModuleLayout, PageHeader, Panel, RunMarker } from "@/components/ModuleLayout"
import { NoProjectState } from "@/components/NoProjectState"
import { OutputLanguagePicker } from "@/components/OutputLanguagePicker"
import { ScreenshotPicker } from "@/components/ScreenshotPicker"
import { useGenerate } from "@/components/useGenerate"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { bugNotesFromDebug, type DebugInput } from "@/lib/debug"
import { callLlm } from "@/lib/llm"
import { useAssets, useSaveDebugSession, useUploadAsset } from "@/lib/queries"
import type { DebugSessionRecord, Platform } from "@/lib/schemas"
import { DebugHistory } from "./DebugHistory"
import { DebugResultView } from "./DebugResultView"

const PLATFORMS: Platform[] = ["web", "desktop", "mobile"]

/** The analysis on screen: a fresh one or one opened from the history. */
interface Shown {
  id: string
  input: DebugInput
  result: DebugAnalysis
  lang: "en" | "pl"
}

/** "Debug this" in Test Code opens this page with the file's code and platform. */
interface Incoming {
  code?: unknown
  platform?: unknown
}

export function DebugPage() {
  const { project, isLoading: projectLoading } = useActiveProject()
  const { lang } = useOutputLanguage()
  const { t } = useI18n()
  const navigate = useNavigate()
  const pid = project?.id ?? ""
  const { data: assets = [] } = useAssets(pid)
  const incoming = (useLocation().state as Incoming | null) ?? {}
  const [code, setCode] = useState(typeof incoming.code === "string" ? incoming.code : "")
  const [error, setError] = useState("")
  const [logs, setLogs] = useState("")
  const [pickedPlatform, setPickedPlatform] = useState<Platform | null>(
    PLATFORMS.find((p) => p === incoming.platform) ?? null,
  )
  const [assetIds, setAssetIds] = useState<string[]>([])
  const [shown, setShown] = useState<Shown | null>(null)
  const save = useSaveDebugSession(pid)
  const upload = useUploadAsset(pid)
  const fileRef = useRef<HTMLInputElement>(null)

  const platform = pickedPlatform ?? project?.platform ?? "web"
  const input: DebugInput = { code: code.trim(), error: error.trim(), logs: logs.trim() }

  const gen = useGenerate(async (signal: AbortSignal) => {
    const res = await callLlm("debug.analyze", pid, { platform, ...input, assetIds }, lang, signal)
    const id = await save.mutateAsync({
      projectId: pid,
      platform,
      input: { ...input, assetId: assetIds[0] ?? null },
      result: res.data,
      outputLanguage: lang,
    })
    setShown({ id, input, result: res.data, lang })
    return res.data
  })

  if (!project) return projectLoading ? null : <NoProjectState />

  const canAnalyze =
    input.error !== "" &&
    input.error.length <= MAX_DEBUG_ERROR &&
    input.code.length <= MAX_DEBUG_CODE &&
    input.logs.length <= MAX_DEBUG_LOGS

  const onUpload = (file: File | undefined) => {
    if (!file) return
    upload.mutate(
      { file, caption: file.name.replace(/\.[^.]+$/, "").slice(0, 120) || t("dbg.screenshot") },
      {
        onSuccess: (asset) => setAssetIds([asset.id]),
        onError: (e) => toast.error(t("common.errorWith", { error: e.message })),
      },
    )
  }

  const createBugReport = (s: Shown) =>
    navigate("/bug-report", { state: { notes: bugNotesFromDebug(s.input, s.result, s.lang) } })

  const open = (r: DebugSessionRecord) =>
    setShown({
      id: r.id,
      input: { code: r.input.code, error: r.input.error, logs: r.input.logs },
      result: r.result,
      lang: r.outputLanguage,
    })

  return (
    <div className="grid gap-4">
      <PageHeader title={t("dbg.title")} description={t("dbg.description")} />
      <ModuleLayout
        input={
          <>
            <Panel
              gutter={
                <RunMarker
                  running={gen.state.status === "loading"}
                  runs={gen.runs}
                  onRun={canAnalyze && !project.isConfidential ? () => gen.run() : undefined}
                />
              }
            >
              <div className="grid gap-4">
                <ConfidentialNotice />
                <div className="grid gap-1.5">
                  <Label htmlFor="debug-platform">{t("dbg.platform")}</Label>
                  <Select value={platform} onValueChange={(v) => setPickedPlatform(v as Platform)}>
                    <SelectTrigger
                      id="debug-platform"
                      className="w-full"
                      data-testid="debug-platform"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PLATFORMS.map((p) => (
                        <SelectItem key={p} value={p} data-testid={`debug-platform-${p}`}>
                          {t(`platform.${p}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Field
                  id="debug-error"
                  label={t("dbg.error")}
                  value={error}
                  onChange={setError}
                  max={MAX_DEBUG_ERROR}
                  rows={6}
                  placeholder={t("dbg.errorPlaceholder")}
                  required
                />
                <Field
                  id="debug-code"
                  label={t("dbg.code")}
                  value={code}
                  onChange={setCode}
                  max={MAX_DEBUG_CODE}
                  rows={6}
                  placeholder={t("dbg.codePlaceholder")}
                />
                <Field
                  id="debug-logs"
                  label={t("dbg.logs")}
                  value={logs}
                  onChange={setLogs}
                  max={MAX_DEBUG_LOGS}
                  rows={4}
                  placeholder={t("dbg.logsPlaceholder")}
                />
                <div className="grid gap-2">
                  <ScreenshotPicker
                    assets={assets}
                    selected={assetIds}
                    onChange={setAssetIds}
                    label={t("dbg.screenshot")}
                    emptyText={t("br.noScreenshots")}
                    max={1}
                  />
                  <div>
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="sr-only"
                      tabIndex={-1}
                      aria-hidden
                      onChange={(e) => {
                        onUpload(e.target.files?.[0])
                        e.target.value = ""
                      }}
                      data-testid="debug-upload-input"
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => fileRef.current?.click()}
                      disabled={upload.isPending}
                      data-testid="debug-upload"
                    >
                      <ImagePlus aria-hidden /> {t("dbg.upload")}
                    </Button>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <OutputLanguagePicker />
                  <AiActionButton
                    onClick={() => gen.run()}
                    disabled={!canAnalyze || gen.state.status === "loading"}
                    data-testid="debug-analyze"
                  >
                    {t("dbg.analyze")}
                  </AiActionButton>
                </div>
              </div>
            </Panel>
            <DebugHistory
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
              <GeneratingState label={t("dbg.analyzing")} onCancel={gen.cancel} />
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
              <EmptyState
                icon={<Stethoscope />}
                title={t("dbg.emptyTitle")}
                data-testid="debug-empty"
              >
                {t("dbg.emptyBody")}
              </EmptyState>
            )}
            {gen.state.status !== "loading" && shown && (
              <DebugResultView
                key={shown.id}
                input={shown.input}
                result={shown.result}
                onCreateBugReport={() => createBugReport(shown)}
              />
            )}
          </>
        }
      />
    </div>
  )
}

function Field({
  id,
  label,
  value,
  onChange,
  max,
  rows,
  placeholder,
  required = false,
}: {
  id: string
  label: string
  value: string
  onChange: (v: string) => void
  max: number
  rows: number
  placeholder: string
  required?: boolean
}) {
  const { t } = useI18n()
  const over = value.trim().length > max
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Textarea
        id={id}
        rows={rows}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        required={required}
        aria-invalid={over}
        aria-describedby={over ? `${id}-limit` : undefined}
        className="max-h-60 overflow-y-auto font-mono text-[12px]"
        data-testid={id}
      />
      {over && (
        <p id={`${id}-limit`} className="text-[12px] text-destructive">
          {t("dbg.tooLong", { n: value.trim().length, max })}
        </p>
      )}
    </div>
  )
}
