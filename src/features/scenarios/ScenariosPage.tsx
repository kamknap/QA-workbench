import { CheckCheck, ListChecks, PenLine, Trash2 } from "lucide-react"
import { useState } from "react"
import { Link, useLocation, useSearchParams } from "react-router"
import { toast } from "sonner"
import { MAX_SCENARIO_REQUIREMENTS, type Depth } from "@shared/tasks.ts"
import { useActiveProject } from "@/app/providers/active-project"
import { useI18n, useOutputLanguage } from "@/app/providers/language"
import { AiActionButton } from "@/components/AiActionButton"
import { ConfidentialNotice } from "@/components/ConfidentialNotice"
import { CopyButton } from "@/components/CopyButton"
import { GenerateError, GeneratingState } from "@/components/GeneratingState"
import { OutputLanguagePicker } from "@/components/OutputLanguagePicker"
import { EmptyState, ModuleLayout, PageHeader, Panel, RunMarker } from "@/components/ModuleLayout"
import { NoProjectState } from "@/components/NoProjectState"
import { ScreenshotPicker } from "@/components/ScreenshotPicker"
import { useGenerate } from "@/components/useGenerate"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { TestCaseSheet } from "@/features/test-cases/TestCaseSheet"
import { testCasesToJiraMarkdown, testCasesToPlainText } from "@/lib/format/test-cases"
import { callLlm } from "@/lib/llm"
import {
  useAssets,
  useCreateTestCases,
  useDeleteTestCases,
  useRequirements,
  useSetTestCaseStatus,
  useTestCases,
} from "@/lib/queries"
import {
  generatedToNew,
  isIncomplete,
  parseFieldRule,
  reviewList,
  type FieldRuleForm,
} from "@/lib/scenarios"
import { techniqueSchema, type Technique, type TestCase } from "@/lib/schemas"
import { FieldRules } from "./FieldRules"
import { ScenarioCard } from "./ScenarioCard"

type RequestedTechnique = Exclude<Technique, "other">

export function ScenariosPage() {
  const { project, isLoading: projectLoading } = useActiveProject()
  const { lang } = useOutputLanguage()
  const { t, tp } = useI18n()
  const pid = project?.id ?? ""
  const { data: requirements = [] } = useRequirements(pid)
  const { data: savedCases = [] } = useTestCases(pid)
  const { data: assets = [] } = useAssets(pid)
  // "Generate scenarios" on a requirement opens this page with ?requirement=<id>.
  const [params] = useSearchParams()
  const fromRequirement = params.get("requirement")
  // "Generate scenarios from this" in the Requirement Reviewer passes pasted text as state.
  const fromStory = (useLocation().state as { story?: unknown } | null)?.story
  const [source, setSource] = useState<"text" | "saved">(
    typeof fromStory === "string" ? "text" : "saved",
  )
  const [story, setStory] = useState(typeof fromStory === "string" ? fromStory : "")
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const [reqIds, setReqIds] = useState<string[]>(fromRequirement ? [fromRequirement] : [])
  const [techniques, setTechniques] = useState<RequestedTechnique[]>([
    "boundary_value_analysis",
    "equivalence_partitioning",
    "state_transition",
    "error_guessing",
  ])
  const [depth, setDepth] = useState<Depth>("standard")
  const [rules, setRules] = useState<FieldRuleForm[]>([])
  const [assetIds, setAssetIds] = useState<string[]>([])
  /** Cases accepted or added by hand during this visit stay in the review list. */
  const [handled, setHandled] = useState<ReadonlySet<string>>(new Set())
  const [editing, setEditing] = useState<TestCase | null>(null)
  const create = useCreateTestCases(pid)
  const setStatus = useSetTestCaseStatus(pid)
  const del = useDeleteTestCases(pid)

  const pickedIds = reqIds.filter((id) => requirements.some((r) => r.id === id))
  const gen = useGenerate(async (signal: AbortSignal) => {
    const res = await callLlm(
      "scenarios.generate",
      pid,
      {
        requirementIds: source === "saved" ? pickedIds : [],
        story: source === "text" ? story : "",
        techniques,
        depth,
        fieldRules: rules.flatMap((r) => parseFieldRule(r) ?? []),
        assetIds,
      },
      lang,
      signal,
    )
    const saved = await create.mutateAsync(generatedToNew(res.data.cases, requirements))
    toast.success(tp("sc.generated", saved.length))
    return saved
  })

  if (!project) return projectLoading ? null : <NoProjectState />

  const review = reviewList(savedCases, handled)
  const accepted = review.filter((c) => c.status === "approved")
  const pending = review.filter((c) => c.status === "draft")
  const rulesOk = !rules.some(isIncomplete)
  const canGenerate =
    (source === "text" ? story.trim() !== "" : pickedIds.length > 0) &&
    techniques.length > 0 &&
    rulesOk
  const busy = setStatus.isPending || del.isPending
  const onError = (e: Error) => toast.error(t("common.errorWith", { error: e.message }))
  const markHandled = (ids: string[]) => setHandled((s) => new Set([...s, ...ids]))

  const decide = (ids: string[], status: TestCase["status"]) => {
    if (status === "approved") markHandled(ids)
    setStatus.mutate({ ids, status }, { onError })
  }
  const discardAll = (ids: string[]) =>
    del.mutate(ids, {
      onSuccess: () => {
        setConfirmDiscard(false)
        toast.success(tp("sc.discardedAll", ids.length))
      },
      onError,
    })
  const discard = (tc: TestCase) =>
    del.mutate([tc.id], {
      onSuccess: () => toast.success(t("sc.discarded", { key: tc.key })),
      onError,
    })

  /** Manual entry works for confidential projects too (SPEC 4.4). */
  const addManualCase = () =>
    setEditing({
      id: "",
      projectId: project.id,
      key: "",
      title: "",
      preconditions: "",
      steps: [{ action: "", data: "", expected: "" }],
      type: "positive",
      technique: "other",
      priority: "medium",
      tags: [],
      status: "draft",
      generated: false,
      requirementKeys:
        source === "saved"
          ? requirements.filter((r) => pickedIds.includes(r.id)).map((r) => r.key)
          : [],
      rationale: "",
    })

  const toggleReq = (id: string, on: boolean) =>
    setReqIds((ids) => (on ? [...ids, id] : ids.filter((x) => x !== id)))
  const full = pickedIds.length >= MAX_SCENARIO_REQUIREMENTS

  return (
    <div className="grid gap-4">
      <PageHeader title={t("sc.title")} description={t("sc.description")} />
      <ModuleLayout
        input={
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
              <Tabs value={source} onValueChange={(v) => setSource(v as "text" | "saved")}>
                <TabsList className="w-full">
                  <TabsTrigger value="saved">{t("sc.savedReqs")}</TabsTrigger>
                  <TabsTrigger value="text">{t("sc.pasteText")}</TabsTrigger>
                </TabsList>
                <TabsContent value="saved" className="mt-2 grid gap-1.5">
                  {requirements.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      {t("sc.noRequirements")}{" "}
                      <Link
                        to="/requirements"
                        className="text-primary underline-offset-2 hover:underline"
                      >
                        {t("nav.requirements")}
                      </Link>
                    </p>
                  ) : (
                    <>
                      <ul
                        className="grid max-h-64 gap-1 overflow-y-auto rounded-xl bg-field p-1.5 ring-1 ring-input"
                        aria-label={t("sc.savedReqs")}
                        data-testid="requirement-picker"
                      >
                        {requirements.map((r) => {
                          const on = pickedIds.includes(r.id)
                          return (
                            <li key={r.id}>
                              <label className="flex cursor-pointer items-start gap-2 rounded-lg px-2 py-1.5 hover:bg-muted has-disabled:cursor-not-allowed has-disabled:opacity-50">
                                <Checkbox
                                  checked={on}
                                  disabled={!on && full}
                                  onCheckedChange={(v) => toggleReq(r.id, v === true)}
                                  className="mt-0.5"
                                  data-testid={`pick-${r.key}`}
                                />
                                <span className="text-sm">
                                  <span className="mr-1.5 font-mono text-[12px] text-muted-foreground">
                                    {r.key}
                                  </span>
                                  {r.title}
                                </span>
                              </label>
                            </li>
                          )
                        })}
                      </ul>
                      <p
                        className="text-[12px] text-muted-foreground"
                        data-testid="requirement-count"
                      >
                        {t("sc.reqLimit", {
                          count: pickedIds.length,
                          max: MAX_SCENARIO_REQUIREMENTS,
                        })}
                      </p>
                    </>
                  )}
                </TabsContent>
                <TabsContent value="text" className="mt-2">
                  <Label htmlFor="story" className="sr-only">
                    {t("sc.storyLabel")}
                  </Label>
                  <Textarea
                    id="story"
                    rows={5}
                    maxLength={8000}
                    value={story}
                    onChange={(e) => setStory(e.target.value)}
                    placeholder={t("sc.storyPlaceholder")}
                    data-testid="story-input"
                  />
                </TabsContent>
              </Tabs>

              <fieldset>
                <legend className="mb-1.5 text-[13px] font-medium text-muted-foreground">
                  {t("sc.techniques")}
                </legend>
                <div className="grid gap-1.5 sm:grid-cols-2" data-testid="techniques">
                  {techniqueSchema.options
                    .filter((tech): tech is RequestedTechnique => tech !== "other")
                    .map((tech) => (
                      <label key={tech} className="flex cursor-pointer items-center gap-2 text-sm">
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
                <span id="depth-label" className="text-[13px] font-medium text-muted-foreground">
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
                  {(["smoke", "standard", "thorough"] as const).map((d) => (
                    <ToggleGroupItem key={d} value={d} className="flex-1">
                      {t(`sc.depth.${d}`)}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
                <p className="text-[12px] text-muted-foreground">{t(`sc.depthHint.${depth}`)}</p>
              </div>

              <fieldset>
                <legend className="mb-1.5 text-[13px] font-medium text-muted-foreground">
                  {t("sc.fieldRules")}{" "}
                  <span className="font-normal text-muted-foreground">{t("sc.optional")}</span>
                </legend>
                <FieldRules rules={rules} onChange={setRules} />
              </fieldset>

              <ScreenshotPicker
                assets={assets}
                selected={assetIds}
                onChange={setAssetIds}
                label={t("sug.screenshots")}
                emptyText={t("br.noScreenshots")}
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <OutputLanguagePicker />
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" onClick={addManualCase} data-testid="add-manual-case">
                    <PenLine /> {t("sc.addManually")}
                  </Button>
                  <AiActionButton
                    variant={review.length > 0 ? "tonal" : "default"}
                    onClick={() => gen.run()}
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
            {gen.state.status === "loading" && (
              <GeneratingState label={t("sc.generating")} onCancel={gen.cancel} />
            )}
            {gen.state.status === "error" && (
              <GenerateError
                message={gen.state.message}
                code={gen.state.code}
                limit={gen.state.limit}
                onRetry={() => gen.run()}
              />
            )}
            {review.length === 0 && gen.state.status !== "loading" && (
              <EmptyState
                icon={<ListChecks />}
                title={t("sc.emptyTitle")}
                data-testid="scenarios-empty"
              >
                {t("sc.emptyBody")}{" "}
                <Link to="/test-cases" className="text-primary underline-offset-2 hover:underline">
                  {t("nav.testCases")}
                </Link>
                .
              </EmptyState>
            )}
            {review.length > 0 && (
              <div className="grid gap-3" data-testid="scenario-review">
                <div className="sticky top-14 z-10 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-raised/90 py-2 pr-2 pl-4 shadow-lift backdrop-blur md:top-3">
                  <p className="text-sm" aria-live="polite" data-testid="review-summary">
                    <span className="font-medium">{tp("sc.cases", review.length)}</span>
                    <span className="text-muted-foreground">
                      {", "}
                      {t("sc.reviewCounts", {
                        accepted: accepted.length,
                        pending: pending.length,
                      })}
                    </span>
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    <CopyButton
                      label="Jira"
                      aria-label={t("sc.copyAccepted")}
                      getText={() => testCasesToJiraMarkdown(accepted, lang)}
                      disabled={accepted.length === 0}
                      data-testid="copy-cases-jira"
                    />
                    <CopyButton
                      label={t("br.textLabel")}
                      aria-label={t("sc.copyAcceptedText")}
                      getText={() => testCasesToPlainText(accepted, lang)}
                      disabled={accepted.length === 0}
                      data-testid="copy-cases-text"
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={pending.length === 0 || busy}
                      onClick={() => setConfirmDiscard(true)}
                      data-testid="discard-all"
                    >
                      <Trash2 /> {t("sc.discardAll")}
                    </Button>
                    <Button
                      size="sm"
                      disabled={pending.length === 0 || busy}
                      onClick={() =>
                        decide(
                          pending.map((c) => c.id),
                          "approved",
                        )
                      }
                      data-testid="approve-all"
                    >
                      <CheckCheck /> {t("sc.approveAll")}
                    </Button>
                  </div>
                </div>
                <p className="text-[12px] text-muted-foreground">{t("sc.reviewNote")}</p>
                <ul className="grid gap-2">
                  {review.map((tc) => (
                    <ScenarioCard
                      key={tc.id}
                      tc={tc}
                      busy={busy}
                      onAccept={() => decide([tc.id], "approved")}
                      onUndo={() => decide([tc.id], "draft")}
                      onEdit={() => setEditing(tc)}
                      onDiscard={() => discard(tc)}
                    />
                  ))}
                </ul>
              </div>
            )}
          </>
        }
      />
      <Dialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
        <DialogContent className="sm:max-w-md" data-testid="discard-all-dialog">
          <DialogHeader>
            <DialogTitle>{tp("sc.discardAllTitle", pending.length)}</DialogTitle>
            <DialogDescription>{t("sc.discardAllBody")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDiscard(false)}>
              {t("common.cancel")}
            </Button>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() => discardAll(pending.map((c) => c.id))}
              data-testid="confirm-discard-all"
            >
              {t("sc.discardAll")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <TestCaseSheet
        testCase={editing}
        onClose={() => setEditing(null)}
        onCreated={(tc) => markHandled([tc.id])}
      />
    </div>
  )
}
