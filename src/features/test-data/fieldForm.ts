import { FIELD_TYPES, type FieldDef, type FieldType } from "@/lib/testdata"

/** A field as the editor holds it: text inputs, possibly incomplete. */
export interface FieldForm {
  key: string
  name: string
  type: FieldType
  required: boolean
  unique: boolean
  minLength: string
  maxLength: string
  min: string
  max: string
  minDate: string
  maxDate: string
  pattern: string
  /** Allowed values, comma separated. */
  values: string
}

let seq = 0
export const newField = (over: Partial<FieldForm> = {}): FieldForm => ({
  key: `f${++seq}`,
  name: "",
  type: "text",
  required: false,
  unique: false,
  minLength: "",
  maxLength: "",
  min: "",
  max: "",
  minDate: "",
  maxDate: "",
  pattern: "",
  values: "",
  ...over,
})

export const defaultFields = () => [
  newField({ name: "name", required: true, minLength: "2", maxLength: "50" }),
  newField({ name: "email", type: "email", required: true, unique: true }),
  newField({ name: "age", type: "integer", min: "18", max: "99" }),
]

const int = (s: string) => (/^\d+$/.test(s.trim()) ? Number(s.trim()) : undefined)
const num = (s: string) => (s.trim() !== "" && Number.isFinite(Number(s)) ? Number(s) : undefined)

/** The rules the field's type uses, from the form; other inputs are ignored. */
export function toFieldDef(f: FieldForm): FieldDef {
  const lengths = ["text", "email", "phone"].includes(f.type)
  const numbers = f.type === "integer" || f.type === "decimal"
  return {
    name: f.name.trim(),
    type: f.type,
    required: f.required,
    unique: f.unique && f.type !== "boolean",
    ...(lengths && int(f.minLength) !== undefined ? { minLength: int(f.minLength) } : {}),
    ...(lengths && int(f.maxLength) !== undefined ? { maxLength: int(f.maxLength) } : {}),
    ...(numbers && num(f.min) !== undefined ? { min: num(f.min) } : {}),
    ...(numbers && num(f.max) !== undefined ? { max: num(f.max) } : {}),
    ...(f.type === "date" && f.minDate ? { minDate: f.minDate } : {}),
    ...(f.type === "date" && f.maxDate ? { maxDate: f.maxDate } : {}),
    ...(f.type === "text" && f.pattern.trim() ? { pattern: f.pattern.trim() } : {}),
    ...(f.type === "enum"
      ? {
          values: [
            ...new Set(
              f.values
                .split(",")
                .map((v) => v.trim())
                .filter(Boolean),
            ),
          ],
        }
      : {}),
  }
}

/** Back to the form, for reopening a saved set. */
export function fromFieldDef(d: FieldDef): FieldForm {
  const s = (v: number | string | undefined) => (v === undefined ? "" : String(v))
  return newField({
    name: d.name,
    type: d.type,
    required: d.required,
    unique: d.unique,
    minLength: s(d.minLength),
    maxLength: s(d.maxLength),
    min: s(d.min),
    max: s(d.max),
    minDate: d.minDate ?? "",
    maxDate: d.maxDate ?? "",
    pattern: d.pattern ?? "",
    values: (d.values ?? []).join(", "),
  })
}

export { FIELD_TYPES }
