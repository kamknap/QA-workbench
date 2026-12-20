import { Plus, Trash2 } from "lucide-react"
import { useI18n } from "@/app/providers/language"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { boundaryValues, equivalencePartitions } from "@/lib/test-design"

export interface FieldRule {
  name: string
  min: string
  max: string
}

export function FieldRules({
  rules,
  onChange,
}: {
  rules: FieldRule[]
  onChange: (r: FieldRule[]) => void
}) {
  const { t } = useI18n()
  const set = (i: number, k: keyof FieldRule, v: string) =>
    onChange(rules.map((r, j) => (j === i ? { ...r, [k]: v } : r)))

  return (
    <div className="grid gap-2" data-testid="field-rules">
      {rules.map((r, i) => {
        const min = Number(r.min)
        const max = Number(r.max)
        const ok =
          r.min !== "" && r.max !== "" && Number.isFinite(min) && Number.isFinite(max) && min <= max
        return (
          <div key={i} className="grid gap-1.5 rounded-md border p-2">
            <div className="grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem_2rem] gap-1.5">
              <Input
                aria-label={t("rules.name", { n: i + 1 })}
                value={r.name}
                placeholder={t("rules.field")}
                onChange={(e) => set(i, "name", e.target.value)}
              />
              <Input
                aria-label={t("rules.min", { n: i + 1 })}
                value={r.min}
                placeholder="min"
                inputMode="decimal"
                onChange={(e) => set(i, "min", e.target.value)}
                className="font-mono"
              />
              <Input
                aria-label={t("rules.max", { n: i + 1 })}
                value={r.max}
                placeholder="max"
                inputMode="decimal"
                onChange={(e) => set(i, "max", e.target.value)}
                className="font-mono"
              />
              <Button
                variant="ghost"
                size="icon"
                aria-label={t("rules.remove", { name: r.name || i + 1 })}
                onClick={() => onChange(rules.filter((_, j) => j !== i))}
                className="text-muted-foreground"
              >
                <Trash2 />
              </Button>
            </div>
            {ok ? (
              <dl
                className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-[11px]"
                data-testid="computed-values"
              >
                <dt className="text-muted-foreground">BVA</dt>
                <dd className="font-mono">{boundaryValues({ min, max }).join(", ")}</dd>
                <dt className="text-muted-foreground">EP</dt>
                <dd className="font-mono">
                  {equivalencePartitions({ min, max })
                    .map(
                      (p) =>
                        `${p.label === "not a number" ? t("rules.notANumber") : p.label} → ${p.representative}`,
                    )
                    .join(" · ")}
                </dd>
              </dl>
            ) : (
              <p className="text-[11px] text-muted-foreground">{t("rules.enterRange")}</p>
            )}
          </div>
        )
      })}
      <div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onChange([...rules, { name: "", min: "", max: "" }])}
        >
          <Plus /> {t("rules.add")}
        </Button>
      </div>
      <p className="text-[11px] text-muted-foreground">{t("rules.note")}</p>
    </div>
  )
}
