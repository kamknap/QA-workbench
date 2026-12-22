import { Check } from "lucide-react"
import { MAX_IMAGES } from "@shared/tasks.ts"
import type { ProjectAsset } from "@/lib/schemas"
import { cn } from "@/lib/utils"

/** Toggle up to MAX_IMAGES project screenshots to send with an AI request. */
export function ScreenshotPicker({
  assets,
  selected,
  onChange,
  label,
  emptyText,
  columns = 4,
  max = MAX_IMAGES,
}: {
  assets: ProjectAsset[]
  selected: string[]
  onChange: (ids: string[]) => void
  label: string
  emptyText: string
  columns?: 3 | 4
  /** At most this many; with 1, picking another screenshot replaces the choice. */
  max?: number
}) {
  return (
    <fieldset className="grid gap-1.5" data-testid="screenshot-picker">
      <legend className="mb-1.5 text-[13px] font-medium text-muted-foreground">
        {label}{" "}
        <span className="font-normal text-muted-foreground">
          ({selected.length}/{max})
        </span>
      </legend>
      {assets.length === 0 ? (
        <p className="text-sm text-muted-foreground">{emptyText}</p>
      ) : (
        <ul className={cn("grid gap-3", columns === 3 ? "grid-cols-3" : "grid-cols-4")}>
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
                    onChange(
                      on
                        ? selected.filter((x) => x !== a.id)
                        : max === 1
                          ? [a.id]
                          : selected.length < max
                            ? [...selected, a.id]
                            : selected,
                    )
                  }
                  className={cn(
                    "relative block w-full overflow-hidden rounded-[9px] transition",
                    on
                      ? "ring-2 ring-primary ring-offset-2 ring-offset-card"
                      : "ring-1 ring-border hover:ring-control",
                  )}
                >
                  <img src={a.url} alt="" className="aspect-[16/10] w-full object-cover" />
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
  )
}
