import { useRef, useState } from "react"
import { Check, Loader2, RefreshCw, SkipForward, Sparkles } from "lucide-react"
import { toast } from "sonner"
import type { RequirementSuggestion } from "@shared/tasks.ts"
import { useActiveProject } from "@/app/providers/active-project"
import { useI18n, useOutputLanguage } from "@/app/providers/language"
import { GenerateError } from "@/components/GeneratingState"
import { ScreenshotPicker } from "@/components/ScreenshotPicker"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { callLlm, type LimitInfo, limitOf } from "@/lib/llm"
import { useAddRequirement, useAssets, useRequirements } from "@/lib/queries"
import { freshSuggestions } from "@/lib/suggestions"

interface Failure {
  message: string
  code?: string
  limit?: LimitInfo
  /** What "Try again" repeats. */
  kind: "batch" | "rewrite"
}

interface Review {
  /** The suggestion on screen, editable before it is added. */
  current: RequirementSuggestion | null
  /** Fetched suggestions waiting to be shown. */
  queue: RequirementSuggestion[]
  /** Titles shown in this session, sent as `exclude` so the model does not repeat them. */
  shown: string[]
  /** Last batch had nothing new. */
  exhausted: boolean
}

const EMPTY: Review = { current: null, queue: [], shown: [], exhausted: false }

const failureOf = (e: unknown, kind: Failure["kind"]): Failure => {
  const code = (e as { code?: unknown }).code
  return {
    kind,
    message: e instanceof Error ? e.message : String(e),
    code: typeof code === "string" ? code : undefined,
    limit: limitOf(e),
  }
}

/**
 * Requirement suggestions (SPEC 5.0a): one AI suggestion at a time with Add,
 * Next, Rewrite (using the details field) and Finish. Batches of 3 are fetched
 * ahead so Next is usually instant. Mount it with a `key` to start fresh.
 */
export function SuggestRequirementsDialog({
  projectId,
  open,
  onOpenChange,
}: {
  projectId: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t, tp } = useI18n()
  const { lang } = useOutputLanguage()
  const { project } = useActiveProject()
  const { data: assets = [] } = useAssets(projectId)
  const { data: requirements = [] } = useRequirements(projectId)
  const add = useAddRequirement(projectId)

  const [started, setStarted] = useState(false)
  const [hint, setHint] = useState("")
  const [selected, setSelected] = useState<string[]>([])
  const [review, setReview] = useState<Review>(EMPTY)
  const [details, setDetails] = useState("")
  const [batchLoading, setBatchLoading] = useState(false)
  const [rewriting, setRewriting] = useState(false)
  const [failure, setFailure] = useState<Failure | null>(null)
  const [added, setAdded] = useState<string[]>([])

  const ctrl = useRef(new AbortController())
  const inflight = useRef(false)
  /** Latest review state for async callbacks. */
  const reviewRef = useRef(review)
  const update = (fn: (r: Review) => Review) => {
    reviewRef.current = fn(reviewRef.current)
    setReview(reviewRef.current)
  }

  const blocked = !!project?.isConfidential

  const known = () => {
    const r = reviewRef.current
    return [
      ...requirements.map((x) => x.title),
      ...r.shown,
      ...r.queue.map((x) => x.title),
      ...(r.current ? [r.current.title] : []),
    ]
  }

  /** Fetches the next batch; shows its first item when nothing is on screen. */
  const loadBatch = async () => {
    if (inflight.current) return
    inflight.current = true
    setBatchLoading(true)
    setFailure(null)
    try {
      const r = reviewRef.current
      const exclude = [...r.shown, ...r.queue.map((x) => x.title)]
      if (r.current) exclude.push(r.current.title)
      const res = await callLlm(
        "requirements.suggest",
        projectId,
        { hint, assetIds: selected, exclude: exclude.slice(-100), rewrite: null },
        lang,
        ctrl.current.signal,
      )
      const fresh = freshSuggestions(res.data.suggestions, known())
      update((prev) => {
        if (prev.current) return { ...prev, queue: [...prev.queue, ...fresh] }
        const [first, ...rest] = fresh
        if (!first) return { ...prev, exhausted: true }
        return {
          ...prev,
          current: first,
          queue: [...prev.queue, ...rest],
          shown: [...prev.shown, first.title],
          exhausted: false,
        }
      })
    } catch (e) {
      if (!ctrl.current.signal.aborted) setFailure(failureOf(e, "batch"))
    } finally {
      inflight.current = false
      setBatchLoading(false)
    }
  }

  /** Drops the current suggestion and shows the next one; fetches more ahead of time. */
  const advance = () => {
    setDetails("")
    update((prev) => {
      const [next, ...rest] = prev.queue
      if (!next) return { ...prev, current: null, exhausted: false }
      return { ...prev, current: next, queue: rest, shown: [...prev.shown, next.title] }
    })
    if (reviewRef.current.queue.length === 0) void loadBatch()
  }

  const start = () => {
    setStarted(true)
    void loadBatch()
  }

  const rewrite = async () => {
    const current = reviewRef.current.current
    if (!current) return
    setRewriting(true)
    setFailure(null)
    try {
      const res = await callLlm(
        "requirements.suggest",
        projectId,
        {
          hint,
          assetIds: selected,
          exclude: [],
          rewrite: { title: current.title, body: current.body, details: details.trim() },
        },
        lang,
        ctrl.current.signal,
      )
      const next = res.data.suggestions[0]!
      setDetails("")
      update((prev) => ({ ...prev, current: next, shown: [...prev.shown, next.title] }))
    } catch (e) {
      if (!ctrl.current.signal.aborted) setFailure(failureOf(e, "rewrite"))
    } finally {
      setRewriting(false)
    }
  }

  const addCurrent = () => {
    const current = reviewRef.current.current
    if (!current) return
    add.mutate(
      { title: current.title.trim(), body: current.body.trim() },
      {
        onSuccess: (r) => {
          toast.success(t("req.added", { key: r.key }))
          setAdded((a) => [...a, r.key])
          advance()
        },
        onError: (e) => toast.error(t("common.errorWith", { error: e.message })),
      },
    )
  }

  const close = (o: boolean) => {
    if (o) return onOpenChange(true)
    ctrl.current.abort()
    onOpenChange(false)
  }

  const edit = (patch: Partial<RequirementSuggestion>) =>
    update((prev) => (prev.current ? { ...prev, current: { ...prev.current, ...patch } } : prev))

  const { current, exhausted } = review
  const busy = rewriting || add.isPending
  const showFailure = failure && (failure.kind === "rewrite" || !current)

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent
        className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl"
        data-testid="suggest-dialog"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="size-4 text-primary" aria-hidden />
            {t("sug.title")}
          </DialogTitle>
          <DialogDescription>
            {started ? t("sug.reviewBody") : t("sug.setupBody")}
          </DialogDescription>
          {started && (
            <p className="text-[13px] font-medium text-primary" data-testid="suggest-added">
              {tp("sug.addedCount", added.length)}
            </p>
          )}
        </DialogHeader>

        {!started ? (
          <div className="grid gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="sug-hint">
                {t("sug.hint")}{" "}
                <span className="font-normal text-muted-foreground">({t("common.optional")})</span>
              </Label>
              <Input
                id="sug-hint"
                value={hint}
                maxLength={1000}
                onChange={(e) => setHint(e.target.value)}
                placeholder={t("sug.hintPlaceholder")}
                data-testid="suggest-hint"
              />
            </div>
            <ScreenshotPicker
              assets={assets}
              selected={selected}
              onChange={setSelected}
              label={t("sug.screenshots")}
              emptyText={t("br.noScreenshots")}
            />
            <p className="text-[12px] text-muted-foreground">
              {t("br.outputLanguage")} <span className="font-mono uppercase">{lang}</span>
            </p>
          </div>
        ) : current ? (
          <div className="grid gap-3" data-testid="suggestion">
            <div className="grid gap-1.5">
              <Label htmlFor="sug-title">{t("req.title")}</Label>
              <Input
                id="sug-title"
                value={current.title}
                maxLength={200}
                onChange={(e) => edit({ title: e.target.value })}
                disabled={busy}
                data-testid="suggestion-title"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="sug-body">{t("req.body")}</Label>
              <Textarea
                id="sug-body"
                rows={8}
                value={current.body}
                onChange={(e) => edit({ body: e.target.value })}
                disabled={busy}
                data-testid="suggestion-body"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="sug-details">{t("sug.details")}</Label>
              <Textarea
                id="sug-details"
                rows={2}
                maxLength={2000}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder={t("sug.detailsPlaceholder")}
                disabled={busy}
                data-testid="suggestion-details"
              />
            </div>
          </div>
        ) : batchLoading ? (
          <div className="grid gap-3" aria-busy="true" data-testid="suggest-loading">
            <p className="flex items-center gap-2 text-sm" role="status">
              <Loader2 className="size-4 animate-spin text-primary" aria-hidden />
              {t("sug.loading")}
            </p>
            <Skeleton className="h-8 w-3/4" />
            <Skeleton className="h-32 w-full" />
          </div>
        ) : exhausted ? (
          <p className="rounded-xl bg-card p-4 text-sm" data-testid="suggest-exhausted">
            {t("sug.exhausted")}
          </p>
        ) : null}

        {showFailure && (
          <GenerateError
            message={failure.message}
            code={failure.code}
            limit={failure.limit}
            onRetry={() => void (failure.kind === "rewrite" ? rewrite() : loadBatch())}
          />
        )}

        <DialogFooter className="gap-2 sm:justify-between">
          {!started ? (
            <>
              <Button variant="ghost" onClick={() => close(false)}>
                {t("common.cancel")}
              </Button>
              <Button onClick={start} disabled={blocked} data-testid="suggest-start">
                <Sparkles aria-hidden /> {t("sug.start")}
              </Button>
            </>
          ) : (
            <>
              <Button variant="ghost" onClick={() => close(false)} data-testid="suggest-finish">
                {t("sug.finish")}
              </Button>
              {current ? (
                <div className="grid grid-cols-2 gap-2 sm:flex">
                  <Button
                    variant="outline"
                    onClick={() => void rewrite()}
                    disabled={busy || blocked}
                    data-testid="suggestion-rewrite"
                  >
                    {rewriting ? <Loader2 className="animate-spin" aria-hidden /> : <RefreshCw />}
                    {t("sug.rewrite")}
                  </Button>
                  <Button
                    variant="outline"
                    onClick={advance}
                    disabled={busy}
                    data-testid="suggestion-next"
                  >
                    <SkipForward /> {t("sug.next")}
                  </Button>
                  <Button
                    onClick={addCurrent}
                    disabled={busy || !current.title.trim()}
                    className="max-sm:order-first max-sm:col-span-2"
                    data-testid="suggestion-add"
                  >
                    <Check /> {t("sug.add")}
                  </Button>
                </div>
              ) : (
                exhausted && (
                  <Button
                    variant="outline"
                    onClick={() => void loadBatch()}
                    disabled={batchLoading || blocked}
                    data-testid="suggest-more"
                  >
                    <RefreshCw /> {t("sug.tryMore")}
                  </Button>
                )
              )}
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
