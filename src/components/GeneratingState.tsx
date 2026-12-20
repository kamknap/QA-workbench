import { Loader2 } from "lucide-react"
import { LLM_LIMITS } from "@shared/limits.ts"
import { useI18n } from "@/app/providers/language"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"

export function GeneratingState({ label, onCancel }: { label: string; onCancel: () => void }) {
  const { t } = useI18n()
  return (
    <div
      className="grid gap-3 rounded-lg border bg-card p-4"
      aria-busy="true"
      data-testid="generating"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-[13px]" role="status">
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
  onRetry,
}: {
  message: string
  code?: string
  onRetry: () => void
}) {
  const { t } = useI18n()
  const known = KNOWN.find((k) => k === code) ?? null
  return (
    <div
      role="alert"
      data-testid="generate-error"
      className="grid gap-2 rounded-lg border border-destructive/40 bg-destructive/5 p-4"
    >
      <p className="font-medium text-destructive">
        {known ? t(`errors.${known}.title`) : t("gen.failed")}
      </p>
      <p className="text-[13px] text-muted-foreground">
        {known ? t(`errors.${known}`, { ...LLM_LIMITS }) : message}
      </p>
      <div>
        <Button variant="outline" size="sm" onClick={onRetry} data-testid="retry-generate">
          {t("gen.tryAgain")}
        </Button>
      </div>
    </div>
  )
}
