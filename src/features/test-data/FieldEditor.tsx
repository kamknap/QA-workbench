import { Plus, Trash2 } from "lucide-react"
import { useI18n } from "@/app/providers/language"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { type FieldProblem, MAX_FIELDS } from "@/lib/testdata"
import { FIELD_TYPES, type FieldForm, newField } from "./fieldForm"

/** Field definitions and rules (SPEC 5.9); only the inputs the type uses are shown. */
export function FieldEditor({
  fields,
  onChange,
  problems,
}: {
  fields: FieldForm[]
  onChange: (fields: FieldForm[]) => void
  problems: Map<number, FieldProblem[]>
}) {
  const { t } = useI18n()
  const set = (i: number, patch: Partial<FieldForm>) =>
    onChange(fields.map((f, j) => (j === i ? { ...f, ...patch } : f)))

  return (
    <fieldset className="grid gap-3" data-testid="td-fields">
      <legend className="mb-1.5 text-sm font-medium">{t("td.fields")}</legend>
      {fields.map((f, i) => {
        const id = (s: string) => `td-${f.key}-${s}`
        const lengths = ["text", "email", "phone"].includes(f.type)
        const numbers = f.type === "integer" || f.type === "decimal"
        const issues = problems.get(i) ?? []
        return (
          <div
            key={f.key}
            className="grid gap-2.5 rounded-2xl bg-raised p-3 ring-1 ring-border"
            data-testid="td-field"
            aria-invalid={issues.length > 0}
          >
            <div className="flex items-end gap-2">
              <div className="grid min-w-0 flex-1 gap-1">
                <Label htmlFor={id("name")} className="text-[12px]">
                  {t("td.fieldName")}
                </Label>
                <Input
                  id={id("name")}
                  value={f.name}
                  onChange={(e) => set(i, { name: e.target.value })}
                  maxLength={60}
                  data-testid="td-field-name"
                />
              </div>
              <div className="grid w-32 gap-1 sm:w-36">
                <Label htmlFor={id("type")} className="text-[12px]">
                  {t("td.fieldType")}
                </Label>
                <Select
                  value={f.type}
                  onValueChange={(v) => set(i, { type: v as FieldForm["type"] })}
                >
                  <SelectTrigger id={id("type")} className="w-full" data-testid="td-field-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FIELD_TYPES.map((ty) => (
                      <SelectItem key={ty} value={ty} data-testid={`td-type-${ty}`}>
                        {t(`td.type.${ty}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => onChange(fields.filter((_, j) => j !== i))}
                disabled={fields.length === 1}
                aria-label={t("td.removeField", { name: f.name || String(i + 1) })}
                data-testid="td-field-remove"
              >
                <Trash2 />
              </Button>
            </div>
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              <label className="flex items-center gap-2 text-[13px]">
                <Checkbox
                  checked={f.required}
                  onCheckedChange={(v) => set(i, { required: v === true })}
                  data-testid="td-field-required"
                />
                {t("td.required")}
              </label>
              {f.type !== "boolean" && (
                <label className="flex items-center gap-2 text-[13px]">
                  <Checkbox
                    checked={f.unique}
                    onCheckedChange={(v) => set(i, { unique: v === true })}
                    data-testid="td-field-unique"
                  />
                  {t("td.unique")}
                </label>
              )}
            </div>
            {(lengths || numbers || f.type === "date") && (
              <div className="grid grid-cols-2 gap-2">
                {lengths && (
                  <>
                    <Rule
                      id={id("minlen")}
                      label={t("td.minLength")}
                      value={f.minLength}
                      onChange={(v) => set(i, { minLength: v })}
                      testId="td-field-min-length"
                      numeric
                    />
                    <Rule
                      id={id("maxlen")}
                      label={t("td.maxLength")}
                      value={f.maxLength}
                      onChange={(v) => set(i, { maxLength: v })}
                      testId="td-field-max-length"
                      numeric
                    />
                  </>
                )}
                {numbers && (
                  <>
                    <Rule
                      id={id("min")}
                      label={t("td.min")}
                      value={f.min}
                      onChange={(v) => set(i, { min: v })}
                      testId="td-field-min"
                      numeric
                    />
                    <Rule
                      id={id("max")}
                      label={t("td.max")}
                      value={f.max}
                      onChange={(v) => set(i, { max: v })}
                      testId="td-field-max"
                      numeric
                    />
                  </>
                )}
                {f.type === "date" && (
                  <>
                    <Rule
                      id={id("mindate")}
                      label={t("td.minDate")}
                      value={f.minDate}
                      onChange={(v) => set(i, { minDate: v })}
                      testId="td-field-min-date"
                      type="date"
                    />
                    <Rule
                      id={id("maxdate")}
                      label={t("td.maxDate")}
                      value={f.maxDate}
                      onChange={(v) => set(i, { maxDate: v })}
                      testId="td-field-max-date"
                      type="date"
                    />
                  </>
                )}
              </div>
            )}
            {f.type === "text" && (
              <Rule
                id={id("pattern")}
                label={t("td.pattern")}
                value={f.pattern}
                onChange={(v) => set(i, { pattern: v })}
                testId="td-field-pattern"
                placeholder="[A-Z]{2}-\d{4}"
                mono
              />
            )}
            {f.type === "enum" && (
              <Rule
                id={id("values")}
                label={t("td.values")}
                value={f.values}
                onChange={(v) => set(i, { values: v })}
                testId="td-field-values"
                placeholder={t("td.valuesPlaceholder")}
              />
            )}
            {issues.map((p) => (
              <p key={p} className="text-[12px] text-destructive" data-testid="td-field-problem">
                {t(`td.problem.${p}`)}
              </p>
            ))}
          </div>
        )
      })}
      <div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => onChange([...fields, newField()])}
          disabled={fields.length >= MAX_FIELDS}
          data-testid="td-add-field"
        >
          <Plus aria-hidden /> {t("td.addField")}
        </Button>
      </div>
    </fieldset>
  )
}

function Rule({
  id,
  label,
  value,
  onChange,
  testId,
  numeric = false,
  type = "text",
  placeholder,
  mono = false,
}: {
  id: string
  label: string
  value: string
  onChange: (v: string) => void
  testId: string
  numeric?: boolean
  type?: "text" | "date"
  placeholder?: string
  mono?: boolean
}) {
  return (
    <div className="grid min-w-0 gap-1">
      <Label htmlFor={id} className="text-[12px]">
        {label}
      </Label>
      <Input
        id={id}
        type={type}
        inputMode={numeric ? "decimal" : undefined}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={mono ? "font-mono text-[12.5px]" : undefined}
        data-testid={testId}
      />
    </div>
  )
}
