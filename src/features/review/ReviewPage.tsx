import { FileSearch } from "lucide-react"
import { useState } from "react"
import { Link, useNavigate, useSearchParams } from "react-router"
import { toast } from "sonner"
import { MAX_REVIEW_TEXT, type RequirementReview } from "@shared/tasks.ts"
import { useActiveProject } from "@/app/providers/active-project"
import { useI18n, useOutputLanguage } from "@/app/providers/language"
import { AiActionButton } from "@/components/AiActionButton"
import { ConfidentialNotice } from "@/components/ConfidentialNotice"
import { GenerateError, GeneratingState } from "@/components/GeneratingState"
import { EmptyState, ModuleLayout, PageHeader, Panel, RunMarker } from "@/components/ModuleLayout"
import { NoProjectState } from "@/components/NoProjectState"
import { ScreenshotPicker } from "@/components/ScreenshotPicker"
import { useGenerate } from "@/components/useGenerate"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { callLlm } from "@/lib/llm"
import {
  useAddRequirement,
  useAssets,
  useLinkReview,
  useRequirements,
  useSaveRequirement,
  useSaveReview,
} from "@/lib/queries"
import { appendCriteria, requirementFromText, requirementText } from "@/lib/review"
import type { RequirementReviewRecord } from "@/lib/schemas"
import { cn } from "@/lib/utils"
import { ReviewHistory } from "./ReviewHistory"
import { ReviewResultView } from "./ReviewResultView"

/** The review on screen: a fresh one or one opened from the history. */
interface Shown {
  reviewId: string
  requirementId: string | null
  text: string
  result: RequirementReview
  lang: "en" | "pl"
}

export function ReviewPage() {
  const { project, isLoading: projectLoading } = useActiveProject()
  const { lang } = useOutputLanguage()
  const { t } = useI18n()
  const navigate = useNavigate()
  const pid = project?.id ?? ""
  const { data: requirements = [] } = useRequirements(pid)
  const { data: assets = [] } = useAssets(pid)
  // "Review with AI" on a requirement opens this page with ?requirement=<id>.
  const [params] = useSearchParams()
  const fromRequirement = params.get("requirement")
  const [source, setSource] = useState<"saved" | "text">(fromRequirement ? "saved" : "text")
  const [text, setText] = useState("")
  const [reqId, setReqId] = useState<string | null>(fromRequirement)
  const [assetIds, setAssetIds] = useState<string[]>([])
  const [shown, setShown] = useState<Shown | null>(null)
  const saveReview = useSaveReview(pid)
  const linkReview = useLinkReview(pid)
  const addRequirement = useAddRequirement(pid)
  const saveRequirement = useSaveRequirement(pid)

  const picked = requirements.find((r) => r.id === reqId) ?? null
  const input = source === "saved" ? (picked ? requirementText(picked) : "") : text.trim()

  const gen = useGenerate(async (signal: AbortSignal) => {
    const requirementId = source === "saved" ? (picked?.id ?? null) : null
    const res = await callLlm("requirements.review", pid, { text: input, assetIds }, lang, signal)
    const reviewId = await saveReview.mutateAsync({
      projectId: pid,
      requirementId,
      inputText: input,
      result: res.data,
      outputLanguage: lang,
    })
    setShown({ reviewId, requirementId, text: input, result: res.data, lang })
    return res.data
  })

  if (!project) return projectLoading ? null : <NoProjectState />

  const canReview = input !== "" && input.length <= MAX_REVIEW_TEXT
  const onError = (e: Error) => toast.error(t("common.errorWith", { error: e.message }))
  const shownRequirement = shown?.requirementId
    ? (requirements.find((r) => r.id === shown.requirementId) ?? null)
    : null
  const criteriaOf = (s: Shown, idx: number[]) =>
    idx.flatMap((i) => s.result.suggestedAcceptanceCriteria[i] ?? [])

  const saveAsRequirement = (idx: number[]) => {
    if (!shown) return
    const { title, body } = requirementFromText(shown.text, criteriaOf(shown, idx), shown.lang)
    addRequirement.mutate(
      { title, body },
      {
        onSuccess: (req) => {
          toast.success(t("req.added", { key: req.key }))
          linkReview.mutate({ id: shown.reviewId, requirementId: req.id })
          setShown({ ...shown, requirementId: req.id })
        },
        onError,
      },
    )
  }

  const addCriteria = (idx: number[]) => {
    if (!shown || !shownRequirement) return
    saveRequirement.mutate(
      {
        ...shownRequirement,
        body: appendCriteria(shownRequirement.body, criteriaOf(shown, idx), shown.lang),
      },
      {
        onSuccess: () =>
          toast.success(t("rev.criteriaAdded", { key: shownRequirement.key, n: idx.length })),
        onError,
      },
    )
  }

  const generateScenarios = () => {
    if (!shown) return
    if (shown.requirementId) navigate(`/scenarios?requirement=${shown.requirementId}`)
    else navigate("/scenarios", { state: { story: shown.text } })
  }

  const open = (r: RequirementReviewRecord) =>
    setShown({
      reviewId: r.id,
      requirementId: r.requirementId,
      text: r.inputText,
      result: r.result,
      lang: r.outputLanguage,
    })

  return (
    <div className="grid gap-4">
      <PageHeader title={t("rev.title")} description={t("rev.description")} />
      <ModuleLayout
        input={
          <>
            <Panel
              gutter={
                <RunMarker
                  running={gen.state.status === "loading"}
                  runs={gen.runs}
                  onRun={canReview && !project.isConfidential ? () => gen.run() : undefined}
                />
              }
            >
              <div className="grid gap-4">
                <ConfidentialNotice />
                <Tabs value={source} onValueChange={(v) => setSource(v as "saved" | "text")}>
                  <TabsList className="w-full">
                    <TabsTrigger value="text">{t("sc.pasteText")}</TabsTrigger>
                    <TabsTrigger value="saved">{t("rev.savedReq")}</TabsTrigger>
                  </TabsList>
                  <TabsContent value="text" className="mt-2 grid gap-1">
                    <Label htmlFor="review-text" className="sr-only">
                      {t("rev.textLabel")}
                    </Label>
                    <Textarea
                      id="review-text"
                      rows={8}
                      maxLength={MAX_REVIEW_TEXT}
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      placeholder={t("rev.textPlaceholder")}
                      data-testid="review-input"
                    />
                    <p className="text-right text-[12px] text-muted-foreground">
                      {text.length}/{MAX_REVIEW_TEXT}
                    </p>
                  </TabsContent>
                  <TabsContent value="saved" className="mt-2">
                    {requirements.length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        {t("rev.noRequirements")}{" "}
                        <Link
                          to="/requirements"
                          className="text-primary underline-offset-2 hover:underline"
                        >
                          {t("nav.requirements")}
                        </Link>
                      </p>
                    ) : (
                      <div
                        role="radiogroup"
                        aria-label={t("rev.savedReq")}
                        className="grid max-h-72 gap-1 overflow-y-auto rounded-xl bg-field p-1.5 ring-1 ring-input"
                        data-testid="review-requirement-picker"
                      >
                        {requirements.map((r) => (
                          <button
                            key={r.id}
                            type="button"
                            role="radio"
                            aria-checked={r.id === reqId}
                            onClick={() => setReqId(r.id)}
                            className={cn(
                              "flex items-start gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted",
                              r.id === reqId && "bg-accent text-accent-foreground hover:bg-accent",
                            )}
                            data-testid={`review-pick-${r.key}`}
                          >
                            <span className="mt-px font-mono text-[12px] text-muted-foreground">
                              {r.key}
                            </span>
                            {r.title}
                          </button>
                        ))}
                      </div>
                    )}
                  </TabsContent>
                </Tabs>

                <ScreenshotPicker
                  assets={assets}
                  selected={assetIds}
                  onChange={setAssetIds}
                  label={t("sug.screenshots")}
                  emptyText={t("br.noScreenshots")}
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[12px] text-muted-foreground">
                    {t("br.outputLanguage")} <span className="font-mono uppercase">{lang}</span>
                    {" · "}
                    {t("rev.questionsInEnglish")}
                  </span>
                  <AiActionButton
                    onClick={() => gen.run()}
                    disabled={!canReview || gen.state.status === "loading"}
                    data-testid="review-run"
                  >
                    {t("rev.run")}
                  </AiActionButton>
                </div>
              </div>
            </Panel>
            <ReviewHistory
              projectId={project.id}
              activeId={shown?.reviewId ?? null}
              onOpen={open}
              onDeleted={(id) => shown?.reviewId === id && setShown(null)}
            />
          </>
        }
        output={
          <>
            {gen.state.status === "loading" && (
              <GeneratingState label={t("rev.running")} onCancel={gen.cancel} />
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
                icon={<FileSearch />}
                title={t("rev.emptyTitle")}
                data-testid="review-empty"
              >
                {t("rev.emptyBody")}
              </EmptyState>
            )}
            {gen.state.status !== "loading" && shown && (
              <ReviewResultView
                key={shown.reviewId + (shown.requirementId ?? "")}
                text={shown.text}
                result={shown.result}
                lang={shown.lang}
                saved={shownRequirement?.key ?? null}
                busy={addRequirement.isPending || saveRequirement.isPending}
                onSaveAsRequirement={saveAsRequirement}
                onAddCriteria={addCriteria}
                onGenerateScenarios={generateScenarios}
              />
            )}
          </>
        }
      />
    </div>
  )
}
