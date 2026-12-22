import { Lock, Search } from "lucide-react"
import { useId, useState } from "react"
import { MAX_API_OPERATIONS } from "@shared/tasks.ts"
import { useI18n } from "@/app/providers/language"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import type { ApiOperation } from "@/lib/api-spec"
import { cn } from "@/lib/utils"

const METHOD_TONE: Record<string, string> = {
  GET: "text-ok",
  POST: "text-primary",
  PUT: "text-warn",
  PATCH: "text-warn",
  DELETE: "text-sev-critical",
}

export function MethodLabel({ method, className }: { method: string; className?: string }) {
  return (
    <span
      className={cn(
        "w-14 shrink-0 font-mono text-[11.5px] font-semibold",
        METHOD_TONE[method] ?? "text-muted-foreground",
        className,
      )}
    >
      {method}
    </span>
  )
}

/** Operations read from the source; up to MAX_API_OPERATIONS can be picked. */
export function OperationPicker({
  operations,
  selected,
  onChange,
}: {
  operations: ApiOperation[]
  selected: string[]
  onChange: (ids: string[]) => void
}) {
  const { t } = useI18n()
  const [query, setQuery] = useState("")
  const labelId = useId()
  const q = query.trim().toLowerCase()
  const visible = q
    ? operations.filter((o) => `${o.id} ${o.summary}`.toLowerCase().includes(q))
    : operations
  const count = operations.filter((o) => selected.includes(o.id)).length
  const full = count >= MAX_API_OPERATIONS

  const toggle = (id: string, on: boolean) =>
    onChange(on ? [...selected, id] : selected.filter((s) => s !== id))
  const pickVisible = () => {
    const room = MAX_API_OPERATIONS - count
    const add = visible.filter((o) => !selected.includes(o.id)).slice(0, room)
    onChange([...selected, ...add.map((o) => o.id)])
  }

  return (
    <fieldset className="grid gap-2" data-testid="api-operations">
      <legend id={labelId} className="mb-1.5 text-sm font-medium">
        {t("api.operations")}
      </legend>
      <div className="flex flex-wrap items-center gap-2">
        {operations.length > 8 && (
          <div className="relative min-w-40 flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("api.filterOperations")}
              aria-label={t("api.filterOperations")}
              className="pl-8"
              data-testid="api-op-filter"
            />
          </div>
        )}
        <Button
          variant="ghost"
          size="sm"
          onClick={pickVisible}
          disabled={full || visible.every((o) => selected.includes(o.id))}
          data-testid="api-op-pick"
        >
          {t("api.pickVisible", { max: MAX_API_OPERATIONS })}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onChange([])}
          disabled={count === 0}
          data-testid="api-op-clear"
        >
          {t("api.clearPicked")}
        </Button>
      </div>
      <ul
        className="grid max-h-72 overflow-y-auto rounded-xl ring-1 ring-input"
        aria-labelledby={labelId}
      >
        {visible.map((o) => {
          const checked = selected.includes(o.id)
          const id = `api-op-${o.id.replace(/[^A-Za-z0-9]+/g, "-")}`
          return (
            <li
              key={o.id}
              className="flex items-start gap-2.5 border-b px-3 py-2 last:border-b-0"
              data-testid="api-op"
              data-op-id={o.id}
            >
              <Checkbox
                id={id}
                checked={checked}
                disabled={!checked && full}
                onCheckedChange={(v) => toggle(o.id, v === true)}
                className="mt-0.5"
                data-testid="api-op-checkbox"
              />
              <label htmlFor={id} className="grid min-w-0 flex-1 cursor-pointer gap-0.5">
                <span className="flex min-w-0 items-center gap-1.5">
                  <MethodLabel method={o.method} />
                  <span className="min-w-0 font-mono text-[12.5px] break-all">{o.path}</span>
                  {o.secured && (
                    <Lock
                      className="size-3 shrink-0 text-muted-foreground"
                      aria-label={t("api.secured")}
                    />
                  )}
                </span>
                {o.summary && (
                  <span className="truncate pl-[3.875rem] text-[12px] text-muted-foreground">
                    {o.summary}
                  </span>
                )}
              </label>
            </li>
          )
        })}
        {visible.length === 0 && (
          <li className="px-3 py-2 text-[12px] text-muted-foreground">{t("api.noMatch")}</li>
        )}
      </ul>
      <p
        className={cn("text-[12px]", full ? "text-warn" : "text-muted-foreground")}
        aria-live="polite"
        data-testid="api-op-count"
      >
        {t("api.pickedCount", { count, max: MAX_API_OPERATIONS })}
      </p>
    </fieldset>
  )
}
