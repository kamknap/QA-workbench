/**
 * Test Data Generator logic (SPEC 5.9), shared by the llm function and the client:
 * rule checks, boundary and invalid sets and simple valid values, all in code.
 * The model only writes realistic valid rows, which this code checks.
 */
import { z } from "zod"

export const FIELD_TYPES = [
  "text",
  "integer",
  "decimal",
  "date",
  "email",
  "phone",
  "enum",
  "boolean",
] as const
export type FieldType = (typeof FIELD_TYPES)[number]

export const MAX_FIELDS = 20
export const MAX_VALID_ROWS = 50

const optNumber = z.number().finite().optional()
export const fieldDefSchema = z.object({
  name: z.string().trim().min(1).max(60),
  type: z.enum(FIELD_TYPES),
  required: z.boolean().default(false),
  minLength: z.number().int().min(0).max(10000).optional(),
  maxLength: z.number().int().min(0).max(10000).optional(),
  /** Numbers for integer/decimal, ISO dates (as YYYYMMDD numbers are not used) via minDate/maxDate. */
  min: optNumber,
  max: optNumber,
  minDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  maxDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  /** A regular expression the whole value must match (text only). */
  pattern: z.string().max(200).optional(),
  /** Allowed values (enum only). */
  values: z.array(z.string().trim().min(1).max(100)).max(50).optional(),
  unique: z.boolean().default(false),
})
export type FieldDef = z.infer<typeof fieldDefSchema>

export type RuleName =
  | "required"
  | "type"
  | "minLength"
  | "maxLength"
  | "min"
  | "max"
  | "pattern"
  | "values"
  | "unique"
  | "synthetic"

const LENGTH_TYPES: FieldType[] = ["text", "email", "phone"]
const hasLength = (f: FieldDef) => LENGTH_TYPES.includes(f.type)

const isRealDate = (s: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const d = new Date(`${s}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
}

/** The pattern as a full-match RegExp, or null when it does not compile. */
export function fullMatch(pattern: string): RegExp | null {
  try {
    return new RegExp(`^(?:${pattern})$`, "u")
  } catch {
    return null
  }
}

const TYPE_RE: Partial<Record<FieldType, RegExp>> = {
  integer: /^-?\d+$/,
  decimal: /^-?\d+(\.\d+)?$/,
  email: /^[^@\s]+@[^@\s]+\.[^@\s]+$/,
  phone: /^\+?[0-9][0-9 ()-]{2,}$/,
  boolean: /^(true|false)$/,
}

/** The first rule the value breaks, or null when it is valid. Empty means "no value". */
export function brokenRule(f: FieldDef, value: string): RuleName | null {
  if (value === "") return f.required ? "required" : null
  const re = TYPE_RE[f.type]
  if (re && !re.test(value)) return "type"
  if (f.type === "date" && !isRealDate(value)) return "type"
  if (f.type === "enum" && f.values && !f.values.includes(value)) return "values"
  if (hasLength(f)) {
    const len = [...value].length
    if (f.minLength !== undefined && len < f.minLength) return "minLength"
    if (f.maxLength !== undefined && len > f.maxLength) return "maxLength"
  }
  if (f.type === "integer" || f.type === "decimal") {
    const n = Number(value)
    if (f.min !== undefined && n < f.min) return "min"
    if (f.max !== undefined && n > f.max) return "max"
  }
  if (f.type === "date") {
    if (f.minDate && value < f.minDate) return "min"
    if (f.maxDate && value > f.maxDate) return "max"
  }
  if (f.type === "text" && f.pattern) {
    const p = fullMatch(f.pattern)
    if (p && !p.test(value)) return "pattern"
  }
  return null
}

/** Reserved domains only (RFC 2606/6761), so generated emails can reach nobody. */
export const isSyntheticEmail = (value: string) =>
  /@(example\.(com|org|net)|[^@\s]+\.(test|example|invalid))$/i.test(value)

export type FieldProblem = "name" | "duplicateName" | "lengthRange" | "range" | "values" | "pattern"

/** Problems in the field definitions themselves, keyed by field index. */
export function fieldProblems(fields: FieldDef[]): { index: number; problem: FieldProblem }[] {
  const out: { index: number; problem: FieldProblem }[] = []
  const seen = new Set<string>()
  fields.forEach((f, index) => {
    const key = f.name.trim().toLowerCase()
    if (!key) out.push({ index, problem: "name" })
    else if (seen.has(key)) out.push({ index, problem: "duplicateName" })
    seen.add(key)
    if (f.minLength !== undefined && f.maxLength !== undefined && f.minLength > f.maxLength) {
      out.push({ index, problem: "lengthRange" })
    }
    if (f.min !== undefined && f.max !== undefined && f.min > f.max) {
      out.push({ index, problem: "range" })
    }
    if (f.minDate && f.maxDate && f.minDate > f.maxDate) out.push({ index, problem: "range" })
    if (f.type === "enum" && (!f.values || f.values.length === 0)) {
      out.push({ index, problem: "values" })
    }
    if (f.pattern && !fullMatch(f.pattern)) out.push({ index, problem: "pattern" })
  })
  return out
}

// ---- simple valid values (code only) ------------------------------------------

const WORDS = [
  "Alpha",
  "Bravo",
  "Charlie",
  "Delta",
  "Echo",
  "Foxtrot",
  "Golf",
  "Hotel",
  "India",
  "Juliett",
  "Kilo",
  "Lima",
  "Mike",
  "November",
  "Oscar",
  "Papa",
  "Quebec",
  "Romeo",
]

const fit = (s: string, min = 0, max = Infinity, pad = "x") => {
  let out = s
  while ([...out].length < min) out += pad
  return [...out].slice(0, Math.min(max, Math.max([...out].length, min))).join("")
}

const addDays = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

const PATTERN_CANDIDATES = (i: number) => [
  `Sample${i + 1}`,
  `sample${i + 1}`,
  `ABC${i + 1}`,
  `abc`,
  String(100 + i),
  `A${i + 1}`,
  `AB-${String(1000 + i)}`,
  `${String(10000 + i)}`,
  `X`,
  `a1`,
  `AB${String(100000 + i)}`,
]

/** A plain valid value for row i, or "" when code cannot build one (a pattern it cannot meet). */
export function simpleValue(f: FieldDef, i: number): string {
  const min = f.minLength ?? 0
  const max = f.maxLength ?? Infinity
  switch (f.type) {
    case "text": {
      if (f.pattern) {
        const p = fullMatch(f.pattern)
        const hit = PATTERN_CANDIDATES(i).find((c) => !p || brokenRule(f, c) === null)
        return hit ?? ""
      }
      return fit(`${WORDS[i % WORDS.length]}${i >= WORDS.length ? i : ""}`, Math.max(min, 1), max)
    }
    case "email": {
      const domain = "@example.com"
      const local = fit(
        `user${i + 1}`,
        Math.max(1, min - domain.length),
        Math.max(1, max - domain.length),
      )
      return `${local}${domain}`
    }
    case "phone": {
      const digits = `+48600${String(100000 + i).slice(-6)}`
      return fit(digits, min, max, "0")
    }
    case "integer": {
      const lo = Math.ceil(f.min ?? 1)
      const hi = Math.floor(f.max ?? lo + 1000)
      return String(lo + (i % (hi - lo + 1)))
    }
    case "decimal": {
      const lo = f.min ?? 1
      const hi = f.max ?? lo + 1000
      const span = Math.max(0, hi - lo)
      const v = lo + ((i * 7.31) % (span || 1))
      return Math.min(hi, Math.max(lo, Math.round(v * 100) / 100)).toFixed(2)
    }
    case "date": {
      const start = f.minDate ?? "2026-01-01"
      const v = addDays(start, i)
      return f.maxDate && v > f.maxDate ? start : v
    }
    case "enum":
      return f.values?.[i % f.values.length] ?? ""
    case "boolean":
      return i % 2 === 0 ? "true" : "false"
  }
}

export type DataRow = string[]

export function simpleRows(fields: FieldDef[], count: number): DataRow[] {
  return Array.from({ length: count }, (_, i) => fields.map((f) => simpleValue(f, i)))
}

// ---- checking model rows --------------------------------------------------------

export interface RowCheck {
  valid: DataRow[]
  /** Index of each dropped row and the first rule it broke. */
  dropped: { row: number; field: string; rule: RuleName }[]
}

/** Keeps rows that meet every rule, are synthetic and keep unique fields unique. */
export function checkRows(fields: FieldDef[], rows: DataRow[]): RowCheck {
  const valid: DataRow[] = []
  const dropped: RowCheck["dropped"] = []
  const seen = fields.map(() => new Set<string>())
  rows.forEach((row, r) => {
    if (row.length !== fields.length) {
      dropped.push({ row: r, field: "", rule: "type" })
      return
    }
    for (let i = 0; i < fields.length; i++) {
      const f = fields[i]!
      const v = row[i]!
      const rule =
        brokenRule(f, v) ??
        (f.type === "email" && v !== "" && !isSyntheticEmail(v) ? "synthetic" : null) ??
        (f.unique && v !== "" && seen[i]!.has(v) ? "unique" : null)
      if (rule) {
        dropped.push({ row: r, field: f.name, rule })
        return
      }
    }
    row.forEach((v, i) => seen[i]!.add(v))
    valid.push(row)
  })
  return { valid, dropped }
}

// ---- boundary and invalid sets ----------------------------------------------------

export interface DesignedRow {
  field: string
  /** "qty = 0", "name length 51". */
  label: string
  valid: boolean
  /** For invalid rows: the rule the value breaks. */
  rule: RuleName | null
  values: DataRow
}

const lengthValue = (f: FieldDef, len: number): string => {
  if (f.type === "email") {
    const domain = "@example.com"
    return len <= domain.length
      ? "a".repeat(Math.max(0, len))
      : "a".repeat(len - domain.length) + domain
  }
  if (f.type === "phone") return len === 0 ? "" : ("+" + "4".repeat(len - 1)).slice(0, len)
  return "a".repeat(Math.max(0, len))
}

function withValue(base: DataRow, index: number, value: string): DataRow {
  return base.map((v, i) => (i === index ? value : v))
}

/** Two-value boundary rows per limit, each row valid except where the value is outside. */
export function boundaryRows(fields: FieldDef[], base: DataRow): DesignedRow[] {
  const out: DesignedRow[] = []
  fields.forEach((f, i) => {
    const push = (label: string, value: string) => {
      const rule = brokenRule(f, value)
      out.push({
        field: f.name,
        label,
        valid: rule === null,
        rule,
        values: withValue(base, i, value),
      })
    }
    if (hasLength(f)) {
      const lens = [
        ...(f.minLength !== undefined ? [f.minLength - 1, f.minLength] : []),
        ...(f.maxLength !== undefined ? [f.maxLength, f.maxLength + 1] : []),
      ].filter((n, k, a) => n >= 0 && a.indexOf(n) === k)
      for (const n of lens) push(`${f.name} length ${n}`, lengthValue(f, n))
    }
    if (f.type === "integer" || f.type === "decimal") {
      const step = f.type === "integer" ? 1 : 0.01
      const fmt = (n: number) => (f.type === "integer" ? String(n) : n.toFixed(2))
      const vals = [
        ...(f.min !== undefined ? [f.min - step, f.min] : []),
        ...(f.max !== undefined ? [f.max, f.max + step] : []),
      ].map((n) => Number(n.toFixed(10)))
      for (const n of [...new Set(vals)]) push(`${f.name} = ${fmt(n)}`, fmt(n))
    }
    if (f.type === "date") {
      const vals = [
        ...(f.minDate ? [addDays(f.minDate, -1), f.minDate] : []),
        ...(f.maxDate ? [f.maxDate, addDays(f.maxDate, 1)] : []),
      ]
      for (const d of [...new Set(vals)]) push(`${f.name} = ${d}`, d)
    }
  })
  return out
}

const WRONG_TYPE: Record<FieldType, string> = {
  text: "",
  integer: "abc",
  decimal: "1,5x",
  date: "2026-02-30",
  email: "not-an-email",
  phone: "phone?",
  enum: "NOT_IN_LIST",
  boolean: "maybe",
}

/** One row per rule a field has, each breaking only that rule. */
export function invalidRows(fields: FieldDef[], base: DataRow): DesignedRow[] {
  const out: DesignedRow[] = []
  fields.forEach((f, i) => {
    const candidates: [RuleName, string, string][] = []
    if (f.required) candidates.push(["required", `${f.name} empty`, ""])
    if (WRONG_TYPE[f.type]) {
      candidates.push([
        f.type === "enum" ? "values" : "type",
        `${f.name} = ${WRONG_TYPE[f.type]}`,
        WRONG_TYPE[f.type],
      ])
    }
    if (hasLength(f) && f.minLength !== undefined && f.minLength > 1) {
      candidates.push([
        "minLength",
        `${f.name} length ${f.minLength - 1}`,
        lengthValue(f, f.minLength - 1),
      ])
    }
    if (hasLength(f) && f.maxLength !== undefined) {
      candidates.push([
        "maxLength",
        `${f.name} length ${f.maxLength + 1}`,
        lengthValue(f, f.maxLength + 1),
      ])
    }
    if (f.type === "integer" || f.type === "decimal") {
      const step = f.type === "integer" ? 1 : 0.01
      const fmt = (n: number) => (f.type === "integer" ? String(n) : n.toFixed(2))
      if (f.min !== undefined)
        candidates.push([
          "min",
          `${f.name} = ${fmt(f.min - step)}`,
          fmt(Number((f.min - step).toFixed(10))),
        ])
      if (f.max !== undefined)
        candidates.push([
          "max",
          `${f.name} = ${fmt(f.max + step)}`,
          fmt(Number((f.max + step).toFixed(10))),
        ])
    }
    if (f.type === "date") {
      if (f.minDate)
        candidates.push(["min", `${f.name} = ${addDays(f.minDate, -1)}`, addDays(f.minDate, -1)])
      if (f.maxDate)
        candidates.push(["max", `${f.name} = ${addDays(f.maxDate, 1)}`, addDays(f.maxDate, 1)])
    }
    if (f.type === "text" && f.pattern) {
      const bad = ["#!?", " ", "@@@", "0"].find((v) => brokenRule(f, v) === "pattern")
      if (bad !== undefined) candidates.push(["pattern", `${f.name} = "${bad}"`, bad])
    }
    for (const [rule, label, value] of candidates) {
      if (brokenRule(f, value) !== rule) continue
      out.push({ field: f.name, label, valid: false, rule, values: withValue(base, i, value) })
    }
  })
  return out
}

// ---- export helpers ------------------------------------------------------------------

/** A value as JSON: numbers and booleans typed, empty as null. */
export function typedValue(f: FieldDef, v: string): string | number | boolean | null {
  if (v === "") return null
  if ((f.type === "integer" || f.type === "decimal") && /^-?\d+(\.\d+)?$/.test(v)) return Number(v)
  if (f.type === "boolean" && (v === "true" || v === "false")) return v === "true"
  return v
}

export const rowObject = (fields: FieldDef[], row: DataRow) =>
  Object.fromEntries(fields.map((f, i) => [f.name, typedValue(f, row[i] ?? "")]))
