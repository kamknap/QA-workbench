import { Plus, Trash2 } from "lucide-react"
import { useI18n } from "@/app/providers/language"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { MAX_FIELD_RULES } from "@shared/tasks.ts"
import { emptyFieldRule, parseFieldRule, type FieldRuleForm } from "@/lib/scenarios"
import { designValues, EMPTY_VALUE, NOT_IN_LIST } from "@/lib/test-design"

/**
 * Field rules of the Scenario Generator (SPEC 5.2): a numeric range or a list of
 * allowed values. BVA and EP values are computed in code and shown live.
 */
export function FieldRules({
  rules,
  onChange,
}: {
  rules: FieldRuleForm[]
  onChange: (r: FieldRuleForm[]) => void
}) {
  const { t } = useI18n()
  const set = (i: number, patch: Partial<FieldRuleForm>) =>
    onChange(rules.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  const label = (l: string) =>
    l === "not a number"
      ? t("rules.notANumber")
      : l === NOT_IN_LIST
        ? t("rules.notInList")
        : l === EMPTY_VALUE
          ? t("rules.empty")
          : l
  const show = (v: number | string) => (v === "" ? '""' : String(v))

  return (
    <div className="grid gap-2" data-testid="field-rules">
      {rules.map((r, i) => {
        const parsed = parseFieldRule(r)
        const design = parsed && designValues(parsed)
        return (
          <div
            key={i}
            className="grid gap-1.5 rounded-xl bg-secondary p-2.5"
            data-testid="field-rule"
          >
            <div className="flex items-center gap-1.5">
              <Input
                aria-label={t("rules.name", { n: i + 1 })}
                value={r.name}
                placeholder={t("rules.field")}
                onChange={(e) => set(i, { name: e.target.value })}
                className="min-w-0 flex-1"
              />
              <ToggleGroup
                type="single"
                variant="outline"
                size="sm"
                value={r.kind}
                onValueChange={(v) => v && set(i, { kind: v as FieldRuleForm["kind"] })}
                aria-label={t("rules.kind", { n: i + 1 })}
              >
                <ToggleGroupItem value="range">{t("rules.range")}</ToggleGroupItem>
                <ToggleGroupItem value="values">{t("rules.values")}</ToggleGroupItem>
              </ToggleGroup>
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
            {r.kind === "range" ? (
              <div className="grid grid-cols-2 gap-1.5">
                <Input
                  aria-label={t("rules.min", { n: i + 1 })}
                  value={r.min}
                  placeholder="min"
                  inputMode="decimal"
                  onChange={(e) => set(i, { min: e.target.value })}
                  className="font-mono"
                />
                <Input
                  aria-label={t("rules.max", { n: i + 1 })}
                  value={r.max}
                  placeholder="max"
                  inputMode="decimal"
                  onChange={(e) => set(i, { max: e.target.value })}
                  className="font-mono"
                />
              </div>
            ) : (
              <Input
                aria-label={t("rules.allowed", { n: i + 1 })}
                value={r.values}
                placeholder={t("rules.allowedPlaceholder")}
                onChange={(e) => set(i, { values: e.target.value })}
              />
            )}
            {design ? (
              <dl
                className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-[12px]"
                data-testid="computed-values"
              >
                {design.boundaryValues.length > 0 && (
                  <>
                    <dt className="text-muted-foreground">BVA</dt>
                    <dd className="font-mono">{design.boundaryValues.join(", ")}</dd>
                  </>
                )}
                <dt className="text-muted-foreground">EP</dt>
                <dd className="font-mono break-words">
                  {design.partitions
                    .map(
                      (p) => `${label(p.label)}${p.valid ? "" : " ✗"} → ${show(p.representative)}`,
                    )
                    .join(" · ")}
                </dd>
              </dl>
            ) : (
              <p className="text-[12px] text-muted-foreground">
                {r.kind === "range" ? t("rules.enterRange") : t("rules.enterValues")}
              </p>
            )}
          </div>
        )
      })}
      <div>
        <Button
          variant="ghost"
          size="sm"
          disabled={rules.length >= MAX_FIELD_RULES}
          onClick={() => onChange([...rules, emptyFieldRule()])}
          data-testid="add-field-rule"
        >
          <Plus /> {t("rules.add")}
        </Button>
      </div>
      <p className="text-[12px] text-muted-foreground">{t("rules.note")}</p>
    </div>
  )
}
