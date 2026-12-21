import { CheckCheck, ListChecks, PenLine, Save } from "lucide-react"
import { useState } from "react"
import { Link, useNavigate, useSearchParams } from "react-router"
import { toast } from "sonner"
import { useActiveProject } from "@/app/providers/active-project"
import { useI18n, useOutputLanguage } from "@/app/providers/language"
import { AiActionButton } from "@/components/AiActionButton"
import { ConfidentialNotice } from "@/components/ConfidentialNotice"
import { GenerateError, GeneratingState } from "@/components/GeneratingState"
import { EmptyState, ModuleLayout, PageHeader, Panel, RunMarker } from "@/components/ModuleLayout"
import { useGenerate } from "@/components/useGenerate"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { api } from "@/lib/prototype-api"
import { CopyButton } from "@/components/CopyButton"
import { testCasesToJiraMarkdown } from "@/lib/format/test-cases"
import { toNewTestCase } from "@/lib/api"
import { useRequirements, useCreateTestCases, useTestCases } from "@/lib/queries"
import { nextTestCaseKey } from "@/lib/requirement-key"
import { techniqueSchema, type Technique, type TestCase } from "@/lib/schemas"
import { mockScenarioInput } from "@/mocks/test-cases"
import { FieldRules, type FieldRule } from "./FieldRules"
import { ScenarioCard, type Decision } from "./ScenarioCard"

type Depth = "smoke" | "standard" | "thorough"

export function ScenariosPage() {
  const { project } = useActiveProject()
  const { lang } = useOutputLanguage()
  const { t, tp } = useI18n()
  const { data: requirements = [] } = useRequirements(project?.id ?? "")
  // "Generate scenarios" on a requirement opens this page with ?requirement=<id>.
  const [params] = useSearchParams()
  const fromRequirement = params.get("requirement")
  const [source, setSource] = useState<"text" | "saved">(fromRequirement ? "saved" : "text")
  const [text, setText] = useState(mockScenarioInput)
  const [reqIds, setReqIds] = useState<string[]>([fromRequirement ?? "r-2"])
  const [techniques, setTechniques] = useState<Technique[]>([
    "boundary_value_analysis",
    "equivalence_partitioning",
    "state_transition",
    "error_guessing",
  ])
  const [depth, setDepth] = useState<Depth>("standard")
  const [rules, setRules] = useState<FieldRule[]>([{ name: "Quantity", min: "1", max: "10" }])
  const [decisions, setDecisions] = useState<Record<string, Decision>>({})
  const [manualIds, setManualIds] = useState<string[]>([])
  const { data: savedCases = [] } = useTestCases(project?.id ?? "")
  const gen = useGenerate((_input: string, signal: AbortSignal) =>
    api.generateScenarios(_input, signal),
  )
  const save = useCreateTestCases(project?.id ?? "")
  const navigate = useNavigate()

  if (!project) return null

  const cases = gen.state.status === "success" ? gen.state.data : []
  const decisionOf = (id: string): Decision => decisions[id] ?? "pending"
  const accepted = cases.filter((c) => decisionOf(c.id) === "accepted")
  const pending = cases.filter((c) => decisionOf(c.id) === "pending")
  const canGenerate =
    (source === "text" ? text.trim() !== "" : reqIds.length > 0) && techniques.length > 0

  const generate = async () => {
    setDecisions({})
    await gen.run(text)
  }

  /** Manual entry works for confidential projects too (SPEC 4.4). */
  const addManualCase = () => {
    const key = nextTestCaseKey([...savedCases, ...cases].map((c) => c.key))
    const tc: TestCase = {
      id: `manual-${Date.now()}`,
      projectId: project.id,
      key,
      title: "",
      preconditions: "",
      steps: [{ action: "", data: "", expected: "" }],
      type: "positive",
      technique: "other",
      priority: "medium",
      tags: [],
      status: "draft",
      generated: false,
      requirementKeys: requirements
        .filter((r) => source === "saved" && reqIds.includes(r.id))
        .map((r) => r.key),
      rationale: "",
    }
    setManualIds((ids) => [...ids, tc.id])
    gen.set([...cases, tc])
  }

  const updateCase = (tc: TestCase) => gen.set(cases.map((c) => (c.id === tc.id ? tc : c)))

  const saveAccepted = () =>
    save.mutate(
      accepted.map((c) =>
        toNewTestCase(
          { ...c, status: "approved" },
          requirements.filter((r) => c.requirementKeys.includes(r.key)).map((r) => r.id),
        ),
      ),
      {
        onSuccess: (saved) => {
          toast.success(tp("sc.saved", saved.length), {
            action: { label: t("sc.openCoverage"), onClick: () => navigate("/coverage") },
          })
          gen.reset()
          setDecisions({})
        },
      },
    )

  return (
    <div className="grid gap-4">
      <PageHeader title={t("sc.title")} description={t("sc.description")} />
      <ModuleLayout
        input={
          <Panel
            title={t("sc.input")}
            gutter={<RunMarker running={gen.state.status === "loading"} runs={gen.runs} />}
          >
            <div className="grid gap-4">
              <ConfidentialNotice />
              <Tabs value={source} onValueChange={(v) => setSource(v as "text" | "saved")}>
                <TabsList className="w-full">
                  <TabsTrigger value="text">{t("sc.pasteText")}</TabsTrigger>
                  <TabsTrigger value="saved">{t("sc.savedReqs")}</TabsTrigger>
                </TabsList>
                <TabsContent value="text" className="mt-2">
                  <Label htmlFor="story" className="sr-only">
                    {t("sc.storyLabel")}
                  </Label>
                  <Textarea
                    id="story"
                    rows={5}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder={t("sc.storyPlaceholder")}
                    data-testid="story-input"
                  />
                </TabsContent>
                <TabsContent value="saved" className="mt-2">
                  <ul className="grid gap-1 rounded-md border p-1" aria-label={t("sc.savedReqs")}>
                    {requirements.map((r) => (
                      <li key={r.id}>
                        <label className="flex cursor-pointer items-start gap-2 rounded px-2 py-1.5 hover:bg-muted">
                          <Checkbox
                            checked={reqIds.includes(r.id)}
                            onCheckedChange={(v) =>
                              setReqIds((ids) =>
                                v ? [...ids, r.id] : ids.filter((x) => x !== r.id),
                              )
                            }
                            className="mt-0.5"
                          />
                          <span className="grid gap-0.5">
                            <span className="text-[13px]">
                              <span className="mr-1.5 font-mono text-[11px] text-muted-foreground">
                                {r.key}
                              </span>
                              {r.title}
                            </span>
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </TabsContent>
              </Tabs>

              <fieldset>
                <legend className="mb-2 text-sm font-medium">{t("sc.techniques")}</legend>
                <div className="grid gap-1.5 sm:grid-cols-2" data-testid="techniques">
                  {techniqueSchema.options
                    .filter((tech) => tech !== "other")
                    .map((tech) => (
                      <label
                        key={tech}
                        className="flex cursor-pointer items-center gap-2 text-[13px]"
                      >
                        <Checkbox
                          checked={techniques.includes(tech)}
                          onCheckedChange={(v) =>
                            setTechniques((ts) =>
                              v ? [...ts, tech] : ts.filter((x) => x !== tech),
                            )
                          }
                        />
                        {t(`technique.${tech}`)}
                      </label>
                    ))}
                </div>
              </fieldset>

              <div className="grid gap-1.5">
                <span id="depth-label" className="text-sm font-medium">
                  {t("sc.depth")}
                </span>
                <ToggleGroup
                  type="single"
                  variant="outline"
                  value={depth}
                  onValueChange={(v) => v && setDepth(v as Depth)}
                  aria-labelledby="depth-label"
                  className="w-full"
                  data-testid="depth"
                >
                  <ToggleGroupItem value="smoke" className="flex-1">
                    {t("sc.depth.smoke")}
                  </ToggleGroupItem>
                  <ToggleGroupItem value="standard" className="flex-1">
                    {t("sc.depth.standard")}
                  </ToggleGroupItem>
                  <ToggleGroupItem value="thorough" className="flex-1">
                    {t("sc.depth.thorough")}
                  </ToggleGroupItem>
                </ToggleGroup>
              </div>

              <fieldset>
                <legend className="mb-2 text-sm font-medium">
                  {t("sc.fieldRules")}{" "}
                  <span className="font-normal text-muted-foreground">{t("sc.optional")}</span>
                </legend>
                <FieldRules rules={rules} onChange={setRules} />
              </fieldset>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-muted-foreground">
                  {t("br.outputLanguage")} <span className="font-mono uppercase">{lang}</span>
                </span>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" onClick={addManualCase} data-testid="add-manual-case">
                    <PenLine /> {t("sc.addManually")}
                  </Button>
                  <AiActionButton
                    onClick={generate}
                    disabled={!canGenerate || gen.state.status === "loading"}
                    data-testid="generate"
                  >
                    {t("br.generate")}
                  </AiActionButton>
                </div>
              </div>
            </div>
          </Panel>
        }
        output={
          <>
            {gen.state.status === "idle" && (
              <EmptyState
                icon={<ListChecks />}
                title={t("sc.emptyTitle")}
                data-testid="scenarios-empty"
              >
                {t("sc.emptyBody")}{" "}
                <Link to="/coverage" className="text-primary underline-offset-2 hover:underline">
                  {t("nav.coverage")}
                </Link>
                .
              </EmptyState>
            )}
            {gen.state.status === "loading" && (
              <GeneratingState label={t("sc.generating")} onCancel={gen.cancel} />
            )}
            {gen.state.status === "error" && (
              <GenerateError message={gen.state.message} code={gen.state.code} onRetry={generate} />
            )}
            {cases.length > 0 && (
              <div className="grid gap-3" data-testid="scenario-review">
                <div className="sticky top-12 z-10 -mx-1 flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-background/95 px-3 py-2 backdrop-blur">
                  <p className="text-[13px]" aria-live="polite" data-testid="review-summary">
                    <span className="font-medium">{tp("sc.cases", cases.length)}</span>
                    <span className="text-muted-foreground">
                      {", "}
                      {t("sc.reviewCounts", {
                        accepted: accepted.length,
                        pending: pending.length,
                      })}
                    </span>
                  </p>
                  <div className="flex gap-1.5">
                    <CopyButton
                      label="Jira"
                      aria-label={t("sc.copyAccepted")}
                      getText={() => testCasesToJiraMarkdown(accepted, lang)}
                      disabled={accepted.length === 0}
                      data-testid="copy-cases-jira"
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={pending.length === 0}
                      onClick={() =>
                        setDecisions((d) => ({
                          ...d,
                          ...Object.fromEntries(pending.map((c) => [c.id, "accepted" as const])),
                        }))
                      }
                      data-testid="approve-all"
                    >
                      <CheckCheck /> {t("sc.approveAll")}
                    </Button>
                    <Button
                      size="sm"
                      disabled={accepted.length === 0 || save.isPending}
                      onClick={saveAccepted}
                      data-testid="save-test-cases"
                    >
                      <Save /> {t("sc.save")} {accepted.length || ""}
                    </Button>
                  </div>
                </div>
                <ul className="grid gap-2">
                  {cases.map((tc) => (
                    <ScenarioCard
                      key={tc.id}
                      tc={tc}
                      decision={decisionOf(tc.id)}
                      onDecide={(d) => setDecisions((s) => ({ ...s, [tc.id]: d }))}
                      onChange={updateCase}
                      startEditing={manualIds.includes(tc.id)}
                    />
                  ))}
                </ul>
              </div>
            )}
          </>
        }
      />
    </div>
  )
}
