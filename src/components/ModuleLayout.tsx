import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string
  description?: ReactNode
  actions?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-lg font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-0.5 text-[13px] text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

/** Module page pattern (SPEC 6): input left, output right; stacked below lg. */
export function ModuleLayout({
  input,
  output,
  className,
}: {
  input: ReactNode
  output: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        "grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start",
        className,
      )}
    >
      <section aria-label="Input" className="grid gap-4 lg:sticky lg:top-4">
        {input}
      </section>
      <section aria-label="Output" className="grid min-w-0 gap-4">
        {output}
      </section>
    </div>
  )
}

export function Panel({
  title,
  actions,
  children,
  className,
  ...rest
}: {
  title?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
} & React.ComponentProps<"div">) {
  return (
    <div className={cn("rounded-lg border bg-card", className)} {...rest}>
      {(title || actions) && (
        <div className="flex min-h-10 items-center justify-between gap-2 border-b px-3 py-1.5">
          {title && <h2 className="text-[13px] font-semibold">{title}</h2>}
          {actions && <div className="flex items-center gap-1">{actions}</div>}
        </div>
      )}
      <div className="p-3">{children}</div>
    </div>
  )
}

export function EmptyState({
  icon,
  title,
  children,
  ...rest
}: { icon?: ReactNode; title: string; children?: ReactNode } & React.ComponentProps<"div">) {
  return (
    <div
      className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-6 py-12 text-center"
      {...rest}
    >
      {icon && <div className="text-muted-foreground [&_svg]:size-6">{icon}</div>}
      <p className="font-medium">{title}</p>
      {children && <div className="max-w-sm text-[13px] text-muted-foreground">{children}</div>}
    </div>
  )
}
