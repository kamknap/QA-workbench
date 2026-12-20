import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"

export function GeneratingState({ label, onCancel }: { label: string; onCancel: () => void }) {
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
          Cancel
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

export function GenerateError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div
      role="alert"
      data-testid="generate-error"
      className="grid gap-2 rounded-lg border border-destructive/40 bg-destructive/5 p-4"
    >
      <p className="font-medium text-destructive">The model returned an invalid result</p>
      <p className="text-[13px] text-muted-foreground">{message}</p>
      <div>
        <Button variant="outline" size="sm" onClick={onRetry} data-testid="retry-generate">
          Try again
        </Button>
      </div>
    </div>
  )
}
