import { Bug, Check, PenLine } from "lucide-react"
import { useState } from "react"
import { useLocation } from "react-router"
import { toast } from "sonner"
import { useActiveProject } from "@/app/providers/active-project"
import { NoProjectState } from "@/components/NoProjectState"
import { useI18n, useOutputLanguage } from "@/app/providers/language"
import { AiActionButton } from "@/components/AiActionButton"
import { ConfidentialNotice } from "@/components/ConfidentialNotice"
import { GenerateError, GeneratingState } from "@/components/GeneratingState"
import { EmptyState, ModuleLayout, PageHeader, Panel, RunMarker } from "@/components/ModuleLayout"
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
import { bugReportToJiraMarkdown } from "@/lib/format/bug-report"
import { callLlm } from "@/lib/llm"
import { useAssets, useSaveBugReport } from "@/lib/queries"
import type { BugReport, BugReportDraft } from "@/lib/schemas"
import { cn } from "@/lib/utils"
import { BugReportEditor } from "./BugReportEditor"
import { BugReportHistory } from "./BugReportHistory"

/** Long option labels are cut with an ellipsis instead of widening the column. */
const SELECT_FIT =
  "w-full min-w-0 *:data-[slot=select-value]:block *:data-[slot=select-value]:truncate"

const NO_ENV = "__none"

/** "Name · details" of the picked environment or device, empty when none is picked. */
const describe = (items: { name: string; details: string }[], picked: string) => {
  const it = items.find((i) => i.name === picked)
  return it ? `${it.name} · ${it.details}` : ""
}

export function BugReportPage() {
  const { project, isLoading } = useActiveProject()
  const { lang } = useOutputLanguage()
  const { t } = useI18n()
  const [notes, setNotes] = useState("")
  const [env, setEnv] = useState<string>(NO_ENV)
  const [device, setDevice] = useState<string>(NO_ENV)
  const [selected, setSelected] = useState<string[]>([])
  /** The saved row the editor shows (null for a new report) and where its content came from. */
  const [origin, setOrigin] = useState<{ savedId: string | null; generated: boolean }>({
    savedId: null,
    generated: true,
  })
  const gen = useGenerate(
    async (raw: string, outputLanguage: "en" | "pl", signal: AbortSignal) =>
      (
        await callLlm(
          "bug_report.polish",
          project!.id,
          {
            rawNotes: raw,
            environment: describe(project!.environments, env),
            device: describe(project!.devices, device),
            assetIds: selected,
          },
          outputLanguage,
          signal,
        )
      ).data,
  )
  const save = useSaveBugReport(project?.id ?? "")
  const { data: assets = [] } = useAssets(project?.id ?? "")

  const openFromHistory = (r: BugReport, copy = false) => {
    setNotes(r.rawNotes)
    setSelected(r.assetIds.filter((id) => assets.some((a) => a.id === id)))
    setOrigin({ savedId: copy ? null : r.id, generated: r.generated })
    const d: BugReportDraft = {
      title: r.title,
      steps: r.steps.length ? r.steps : [""],
      expected: r.expected,
      actual: r.actual,
      environment: r.environment,
      severity: r.severity,
      priority: r.priority,
      notesForReporter: r.notesForReporter,
    }
    gen.set(copy ? { ...d, title: `${d.title} ${t("br.copySuffix")}`.slice(0, 120) } : d)
  }
  // "Open in Bug Report" from the tracker passes the bug in the navigation state.
  // It is loaded once per navigation, during render (no effect needed).
  const location = useLocation()
  const incoming = (location.state as { openBug?: BugReport } | null)?.openBug
  const { isSuccess: assetsLoaded } = useAssets(project?.id ?? "")
  const [handled, setHandled] = useState<string | null>(null)
  if (incoming && assetsLoaded && handled !== location.key) {
    setHandled(location.key)
    openFromHistory(incoming)
  }

  if (!project) return isLoading ? null : <NoProjectState />

  const draft = gen.state.status === "success" ? gen.state.data : null
  const generate = () => {
    setOrigin({ savedId: null, generated: true })
    void gen.run(notes, lang)
  }

  const onSave = () => {
    if (!draft) return
    if (!draft.title.trim()) {
      toast.error(t("br.titleRequired"))
      return
    }
    save.mutate(
      {
        id: origin.savedId ?? undefined,
        rawNotes: notes,
        draft,
        assetIds: selected,
        generated: origin.generated,
        markdown: bugReportToJiraMarkdown(draft, lang),
      },
      {
        onSuccess: (saved) => {
          setOrigin((o) => ({ ...o, savedId: saved.id }))
          toast.success(t("br.savedKey", { key: saved.key }))
        },
        onError: (e) => toast.error(t("common.errorWith", { error: e.message })),
      },
    )
  }

  /** Manual entry works for confidential projects too (SPEC 4.4). */
  const writeManually = () => {
    setOrigin({ savedId: null, generated: false })
    const envDetails = project.environments.find((e) => e.name === env)
    const deviceDetails = project.devices.find((d) => d.name === device)
    gen.set({
      title: "",
      steps: [""],
      expected: "",
      actual: "",
      environment: [
        envDetails && `${envDetails.name} · ${envDetails.details}`,
        deviceDetails && `${deviceDetails.name} (${deviceDetails.details})`,
      ]
        .filter(Boolean)
        .join(" · "),
      severity: "minor",
      priority: "medium",
      notesForReporter: [],
    })
  }

  return (
    <div className="grid gap-4">
      <PageHeader title={t("br.title")} description={t("br.description")} />
      <ModuleLayout
        input={
          <>
            <Panel
              title={t("br.yourNotes")}
              gutter={<RunMarker running={gen.state.status === "loading"} runs={gen.runs} />}
            >
              <div className="grid gap-3">
                <ConfidentialNotice />
                <div className="grid gap-1.5">
                  <Label htmlFor="raw-notes">{t("br.rawNotes")}</Label>
                  <Textarea
                    id="raw-notes"
                    rows={6}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={t("br.rawPlaceholder")}
                    data-testid="raw-notes"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="grid min-w-0 gap-1.5">
                    <Label htmlFor="br-input-env">{t("br.environment")}</Label>
                    <Select value={env} onValueChange={setEnv}>
                      <SelectTrigger
                        id="br-input-env"
                        className={SELECT_FIT}
                        data-testid="input-environment"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NO_ENV}>{t("br.notSpecified")}</SelectItem>
                        {project.environments.map((e) => (
                          <SelectItem key={e.name} value={e.name}>
                            {e.name} <span className="text-muted-foreground">· {e.details}</span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid min-w-0 gap-1.5">
                    <Label htmlFor="br-input-device">{t("br.device")}</Label>
                    <Select value={device} onValueChange={setDevice}>
                      <SelectTrigger
                        id="br-input-device"
                        className={SELECT_FIT}
                        data-testid="input-device"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NO_ENV}>{t("br.notSpecified")}</SelectItem>
                        {project.devices.map((e) => (
                          <SelectItem key={e.name} value={e.name}>
                            {e.name} <span className="text-muted-foreground">· {e.details}</span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <fieldset className="grid gap-1.5">
                  <legend className="mb-1.5 text-sm font-medium">
                    {t("br.screenshots")}{" "}
                    <span className="font-normal text-muted-foreground">({selected.length}/5)</span>
                  </legend>
                  {assets.length === 0 ? (
                    <p className="text-[13px] text-muted-foreground">{t("br.noScreenshots")}</p>
                  ) : (
                    <ul className="grid grid-cols-4 gap-2">
                      {assets.map((a) => {
                        const on = selected.includes(a.id)
                        return (
                          <li key={a.id}>
                            <button
                              type="button"
                              aria-pressed={on}
                              aria-label={a.caption}
                              title={a.caption}
                              onClick={() =>
                                setSelected((s) =>
                                  on
                                    ? s.filter((x) => x !== a.id)
                                    : s.length < 5
                                      ? [...s, a.id]
                                      : s,
                                )
                              }
                              className={cn(
                                "relative block w-full overflow-hidden rounded-md border-2 transition",
                                on
                                  ? "border-primary"
                                  : "border-transparent opacity-70 hover:opacity-100",
                              )}
                            >
                              <img
                                src={a.url}
                                alt=""
                                className="aspect-[16/10] w-full object-cover"
                              />
                              {on && (
                                <span className="absolute top-1 right-1 flex size-4 items-center justify-center rounded-full bg-primary text-primary-foreground">
                                  <Check className="size-3" aria-hidden />
                                </span>
                              )}
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </fieldset>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-muted-foreground">
                    {t("br.outputLanguage")} <span className="font-mono uppercase">{lang}</span>
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" onClick={writeManually} data-testid="write-manually">
                      <PenLine /> {t("br.writeManually")}
                    </Button>
                    <AiActionButton
                      onClick={generate}
                      disabled={!notes.trim() || gen.state.status === "loading"}
                      data-testid="generate"
                    >
                      {t("br.generate")}
                    </AiActionButton>
                  </div>
                </div>
              </div>
            </Panel>
            <div className="max-lg:hidden">
              <BugReportHistory
                projectId={project.id}
                onOpen={(r) => openFromHistory(r)}
                onDuplicate={(r) => openFromHistory(r, true)}
                onDeleted={(id) =>
                  setOrigin((o) => (o.savedId === id ? { ...o, savedId: null } : o))
                }
              />
            </div>
          </>
        }
        output={
          <>
            {gen.state.status === "idle" && (
              <EmptyState icon={<Bug />} title={t("br.emptyTitle")} data-testid="bug-report-empty">
                {t("br.emptyBody")}
              </EmptyState>
            )}
            {gen.state.status === "loading" && (
              <GeneratingState label={t("br.polishing")} onCancel={gen.cancel} />
            )}
            {gen.state.status === "error" && (
              <GenerateError message={gen.state.message} code={gen.state.code} onRetry={generate} />
            )}
            {draft && (
              <BugReportEditor
                value={draft}
                onChange={gen.set}
                saving={save.isPending}
                onSave={onSave}
              />
            )}
            <div className="lg:hidden">
              <BugReportHistory
                projectId={project.id}
                onOpen={(r) => openFromHistory(r)}
                onDuplicate={(r) => openFromHistory(r, true)}
                onDeleted={(id) =>
                  setOrigin((o) => (o.savedId === id ? { ...o, savedId: null } : o))
                }
              />
            </div>
          </>
        }
      />
    </div>
  )
}
