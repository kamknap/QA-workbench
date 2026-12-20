import { Bug, Check, PenLine } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { useActiveProject } from "@/app/providers/active-project"
import { useOutputLanguage } from "@/app/providers/language"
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
import { api } from "@/lib/mock-api"
import { useAssets, useSaveBugReport } from "@/lib/queries"
import type { BugReport, BugReportDraft } from "@/lib/schemas"
import { cn } from "@/lib/utils"
import { mockRawNotes } from "@/mocks/bug-reports"
import { BugReportEditor } from "./BugReportEditor"
import { BugReportHistory } from "./BugReportHistory"

const NO_ENV = "__none"

export function BugReportPage() {
  const { project } = useActiveProject()
  const { lang } = useOutputLanguage()
  const [notes, setNotes] = useState(mockRawNotes)
  const [env, setEnv] = useState<string>(NO_ENV)
  const [device, setDevice] = useState<string>(NO_ENV)
  const [selected, setSelected] = useState<string[]>(["a-3"])
  const gen = useGenerate((raw: string, outputLanguage: "en" | "pl", signal: AbortSignal) =>
    api.polishBugReport(raw, outputLanguage, signal),
  )
  const save = useSaveBugReport(project?.id ?? "")
  const { data: assets = [] } = useAssets(project?.id ?? "")

  if (!project) return null

  const draft = gen.state.status === "success" ? gen.state.data : null
  const generate = () => gen.run(notes, lang)

  /** Manual entry works for confidential projects too (SPEC 4.4). */
  const writeManually = () => {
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

  const openFromHistory = (r: BugReport, copy = false) => {
    setNotes(r.rawNotes)
    const d: BugReportDraft = { ...r }
    gen.set(copy ? { ...d, title: `${d.title} (copy)` } : d)
  }

  return (
    <div className="grid gap-4">
      <PageHeader
        title="Bug Report Polisher"
        description="Turn rough notes into a clear, reproducible bug report."
      />
      <ModuleLayout
        input={
          <>
            <Panel
              title="Your notes"
              gutter={<RunMarker running={gen.state.status === "loading"} runs={gen.runs} />}
            >
              <div className="grid gap-3">
                <ConfidentialNotice />
                <div className="grid gap-1.5">
                  <Label htmlFor="raw-notes">Raw notes</Label>
                  <Textarea
                    id="raw-notes"
                    rows={6}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Paste what you noticed, in any language. Typos are fine."
                    data-testid="raw-notes"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="grid gap-1.5">
                    <Label htmlFor="br-input-env">Environment</Label>
                    <Select value={env} onValueChange={setEnv}>
                      <SelectTrigger
                        id="br-input-env"
                        className="w-full"
                        data-testid="input-environment"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NO_ENV}>Not specified</SelectItem>
                        {project.environments.map((e) => (
                          <SelectItem key={e.name} value={e.name}>
                            {e.name} <span className="text-muted-foreground">· {e.details}</span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid gap-1.5">
                    <Label htmlFor="br-input-device">Device or browser</Label>
                    <Select value={device} onValueChange={setDevice}>
                      <SelectTrigger
                        id="br-input-device"
                        className="w-full"
                        data-testid="input-device"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NO_ENV}>Not specified</SelectItem>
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
                    Screenshots{" "}
                    <span className="font-normal text-muted-foreground">({selected.length}/5)</span>
                  </legend>
                  {assets.length === 0 ? (
                    <p className="text-[13px] text-muted-foreground">
                      No screenshots in this project.
                    </p>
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
                    Output language: <span className="font-mono uppercase">{lang}</span>
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" onClick={writeManually} data-testid="write-manually">
                      <PenLine /> Write manually
                    </Button>
                    <AiActionButton
                      onClick={generate}
                      disabled={!notes.trim() || gen.state.status === "loading"}
                      data-testid="generate"
                    >
                      Generate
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
              />
            </div>
          </>
        }
        output={
          <>
            {gen.state.status === "idle" && (
              <EmptyState icon={<Bug />} title="No report yet" data-testid="bug-report-empty">
                Write your notes and press Generate, or fill in the report yourself with Write
                manually. You can edit every field before saving and copying.
              </EmptyState>
            )}
            {gen.state.status === "loading" && (
              <GeneratingState label="Polishing your notes…" onCancel={gen.cancel} />
            )}
            {gen.state.status === "error" && (
              <GenerateError message={gen.state.message} onRetry={generate} />
            )}
            {draft && (
              <BugReportEditor
                value={draft}
                onChange={gen.set}
                saving={save.isPending}
                onSave={() =>
                  save.mutate(
                    { rawNotes: notes, draft },
                    { onSuccess: () => toast.success("Bug report saved") },
                  )
                }
              />
            )}
            <div className="lg:hidden">
              <BugReportHistory
                projectId={project.id}
                onOpen={(r) => openFromHistory(r)}
                onDuplicate={(r) => openFromHistory(r, true)}
              />
            </div>
          </>
        }
      />
    </div>
  )
}
