import { Loader2 } from "lucide-react"
import { LLM_LIMITS } from "@shared/limits.ts"
import { useI18n } from "@/app/providers/language"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import type { LimitInfo } from "@/lib/llm"

export function GeneratingState({ label, onCancel }: { label: string; onCancel: () => void }) {
  const { t } = useI18n()
  return (
    <div
      className="grid gap-3 rounded-[18px] bg-raised p-6 shadow-lift"
      aria-busy="true"
      data-testid="generating"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-sm" role="status">
          <Loader2 className="size-4 animate-spin text-primary" aria-hidden />
          {label}
        </p>
        <Button variant="outline" size="sm" onClick={onCancel} data-testid="cancel-generate">
          {t("gen.cancel")}
        </Button>
      </div>
      <Skeleton className="h-8 w-3/4" />
      <Skeleton className="h-20 w-full" />
      <div className="grid grid-cols-2 gap-3">
        <Skeleton className="h-16" />
        <Skeleton className="h-16" />
      </div>
    </div>
  )
}

/** Error codes with their own explanation; anything else shows the server message. */
const KNOWN = [
  "invalid_model_output",
  "rate_limited",
  "local_limit",
  "confidential_project",
  "forbidden",
  "unauthorized",
  "not_configured",
  "network",
] as const

export function GenerateError({
  message,
  code,
  limit,
  onRetry,
}: {
  message: string
  code?: string
  /** For rate_limited: which limit, the wait Gemini asked for and its own text. */
  limit?: LimitInfo
  onRetry: () => void
}) {
  const { t } = useI18n()
  const known = KNOWN.find((k) => k === code) ?? null
  const reason = code === "rate_limited" ? limit?.reason : undefined
  if (reason) {
    return (
      <div
        role="alert"
        data-testid="generate-error"
        data-reason={reason}
        className="grid gap-2 rounded-[18px] bg-destructive/8 p-5"
      >
        <p className="font-medium text-destructive">{t(`errors.limit.${reason}.title`)}</p>
        <p className="text-sm text-muted-foreground">{t(`errors.limit.${reason}`)}</p>
        {limit?.retryAfter !== undefined && (
          <p className="text-sm text-muted-foreground" data-testid="limit-retry-after">
            {t("errors.limit.retryAfter", { seconds: limit.retryAfter })}
          </p>
        )}
        {limit?.detail && (
          <p className="text-xs break-words text-muted-foreground" data-testid="limit-detail">
            {t("errors.limit.detail")}: <code className="font-mono">{limit.detail}</code>
          </p>
        )}
        <div>
          <Button variant="outline" size="sm" onClick={onRetry} data-testid="retry-generate">
            {t("gen.tryAgain")}
          </Button>
        </div>
      </div>
    )
  }
  return (
    <div
      role="alert"
      data-testid="generate-error"
      className="grid gap-2 rounded-[18px] bg-destructive/8 p-5"
    >
      <p className="font-medium text-destructive">
        {known ? t(`errors.${known}.title`) : t("gen.failed")}
      </p>
      <p className="text-sm text-muted-foreground">
        {known ? t(`errors.${known}`, { ...LLM_LIMITS }) : message}
      </p>
      {code === "invalid_model_output" && limit?.detail && (
        <p className="text-xs break-words text-muted-foreground" data-testid="invalid-detail">
          {t("errors.invalid_model_output.detail")}:{" "}
          <code className="font-mono">{limit.detail}</code>
        </p>
      )}
      <div>
        <Button variant="outline" size="sm" onClick={onRetry} data-testid="retry-generate">
          {t("gen.tryAgain")}
        </Button>
      </div>
    </div>
  )
}
