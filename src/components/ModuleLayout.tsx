import { Play } from "lucide-react"
import { useI18n } from "@/app/providers/language"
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
    <div className="mb-2 flex flex-wrap items-start justify-between gap-3 md:min-h-14 md:pr-52 xl:flex-nowrap">
      <div className="min-w-0">
        <h1 className="text-2xl leading-tight font-semibold tracking-tight md:text-[28px]">
          {title}
        </h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 xl:shrink-0">{actions}</div>}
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
  const { t } = useI18n()
  return (
    <div
      className={cn(
        "grid gap-6 lg:gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start",
        className,
      )}
    >
      <section aria-label={t("layout.input")} className="grid gap-8 lg:sticky lg:top-6">
        {input}
      </section>
      <section
        aria-label={t("layout.output")}
        className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4"
      >
        {output}
      </section>
    </div>
  )
}

/**
 * A group on the page. The default tray is recessed and holds what the user types;
 * `raised` is a white document for a result; `plain` has no surface (lists).
 */
export function Panel({
  title,
  actions,
  children,
  className,
  gutter,
  surface = "tray",
  ...rest
}: {
  title?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
  surface?: "tray" | "raised" | "plain"
  /** Notebook-style run marker shown left of the cell on wide screens. */
  gutter?: ReactNode
} & React.ComponentProps<"div">) {
  const cell = (
    <div
      className={cn(
        "min-w-0",
        surface === "tray" && "rounded-[18px] bg-card",
        surface === "raised" && "rounded-[18px] bg-raised shadow-lift",
        !gutter && className,
      )}
      {...(gutter ? {} : rest)}
    >
      {(title || actions) && (
        <div
          className={cn(
            "flex flex-wrap items-center justify-between gap-2",
            surface === "tray" && "px-4.5 pt-4",
            surface === "raised" && "min-h-13 border-b py-2.5 pr-3 pl-6",
            surface === "plain" && "border-b pb-2.5",
          )}
        >
          {title && <h2 className="text-[15px] font-semibold">{title}</h2>}
          {actions && <div className="flex items-center gap-1">{actions}</div>}
        </div>
      )}
      <div className={cn(surface === "tray" && "p-4.5", surface === "raised" && "px-6 pt-5 pb-6")}>
        {children}
      </div>
    </div>
  )
  if (!gutter) return cell
  return (
    <div className={cn("grid gap-3 md:grid-cols-[2.75rem_minmax(0,1fr)]", className)} {...rest}>
      <div className="hidden md:block">{gutter}</div>
      {cell}
    </div>
  )
}

/**
 * `[ ]` before the first run, `[*]` while running, `[n]` after the n-th run.
 * Like in a notebook, the marker is also the run button of its cell.
 */
export function RunMarker({
  running,
  runs,
  onRun,
}: {
  running: boolean
  runs: number
  /** Leave out while the cell cannot run: the marker is then disabled. */
  onRun?: () => void
}) {
  const { t, tp } = useI18n()
  const state = running ? t("run.running") : runs ? tp("run.count", runs) : t("run.never")
  return (
    <button
      type="button"
      onClick={onRun}
      disabled={running || !onRun}
      aria-label={running ? state : `${t("run.start")}. ${state}`}
      title={state}
      data-testid="run-marker"
      className="group relative grid size-11 place-items-center rounded-full font-mono text-[13px] font-medium text-muted-foreground ring-[1.5px] ring-input outline-none ring-inset focus-visible:ring-[3px] focus-visible:ring-ring/50 enabled:hover:text-primary"
    >
      {running && (
        <svg
          viewBox="0 0 44 44"
          className="absolute inset-0 animate-run-ring fill-none stroke-running stroke-[3]"
          aria-hidden
        >
          <circle cx="22" cy="22" r="20" strokeDasharray="88 38" strokeLinecap="round" />
        </svg>
      )}
      <span className="group-enabled:group-hover:hidden group-enabled:group-focus-visible:hidden">
        [{running ? "*" : runs || "\u00a0"}]
      </span>
      <Play
        className="hidden size-4 fill-current group-enabled:group-hover:block group-enabled:group-focus-visible:block"
        aria-hidden
      />
    </button>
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
      className="flex flex-col items-center justify-center gap-2 rounded-[18px] bg-card px-6 py-16 text-center"
      {...rest}
    >
      {icon && <div className="text-muted-foreground [&_svg]:size-6">{icon}</div>}
      <p className="text-base font-semibold">{title}</p>
      {children && <div className="max-w-sm text-sm text-muted-foreground">{children}</div>}
    </div>
  )
}
