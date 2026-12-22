import { describe, expect, it } from "vitest"
import {
  allSetsJson,
  boundaryRows,
  brokenRule,
  buildSets,
  checkRows,
  codeOnlyRows,
  type FieldDef,
  fieldProblems,
  invalidRows,
  isSyntheticEmail,
  setToCsv,
  setToJson,
  simpleRows,
  unmetFields,
} from "@/lib/testdata"

const f = (over: Partial<FieldDef> & Pick<FieldDef, "name" | "type">): FieldDef => ({
  required: false,
  unique: false,
  ...over,
})

const FIELDS: FieldDef[] = [
  f({ name: "name", type: "text", required: true, minLength: 2, maxLength: 5 }),
  f({ name: "email", type: "email", required: true, unique: true }),
  f({ name: "qty", type: "integer", min: 1, max: 99 }),
  f({ name: "price", type: "decimal", min: 0.5 }),
  f({ name: "born", type: "date", minDate: "2000-01-01", maxDate: "2008-12-31" }),
  f({ name: "plan", type: "enum", values: ["free", "pro"], required: true }),
  f({ name: "news", type: "boolean" }),
  f({ name: "code", type: "text", pattern: "[A-Z]{2}-\\d{4}" }),
]

describe("brokenRule", () => {
  it("checks type, length, range, enum, date and pattern", () => {
    const [name, email, qty, price, born, plan, news, code] = FIELDS as [FieldDef, ...FieldDef[]]
    expect(brokenRule(name, "")).toBe("required")
    expect(brokenRule(qty!, "")).toBeNull()
    expect(brokenRule(name, "A")).toBe("minLength")
    expect(brokenRule(name, "Zażółć")).toBe("maxLength")
    expect(brokenRule(name, "Łucja")).toBeNull()
    expect(brokenRule(email!, "a@b")).toBe("type")
    expect(brokenRule(qty!, "1.5")).toBe("type")
    expect(brokenRule(qty!, "100")).toBe("max")
    expect(brokenRule(price!, "0.49")).toBe("min")
    expect(brokenRule(born!, "2026-02-30")).toBe("type")
    expect(brokenRule(born!, "2009-01-01")).toBe("max")
    expect(brokenRule(plan!, "gold")).toBe("values")
    expect(brokenRule(news!, "yes")).toBe("type")
    expect(brokenRule(code!, "AB-1234")).toBeNull()
    expect(brokenRule(code!, "AB-12345")).toBe("pattern")
  })

  it("accepts only reserved email domains as synthetic", () => {
    expect(isSyntheticEmail("a@example.com")).toBe(true)
    expect(isSyntheticEmail("a@shop.test")).toBe(true)
    expect(isSyntheticEmail("a@gmail.com")).toBe(false)
  })
})

describe("simple rows and row checks", () => {
  it("builds valid code-only rows, the pattern included", () => {
    const rows = simpleRows(FIELDS, 12)
    expect(checkRows(FIELDS, rows).valid).toHaveLength(12)
    expect(rows[0]).toEqual([
      "Alpha",
      "user1@example.com",
      "1",
      "0.50",
      "2000-01-01",
      "free",
      "true",
      "AB-1000",
    ])
    expect(codeOnlyRows(FIELDS, 3)).toHaveLength(3)
    expect(unmetFields(FIELDS)).toEqual([])
    expect(
      unmetFields([f({ name: "x", type: "text", required: true, pattern: "[q]{7}" })]),
    ).toEqual(["x"])
  })

  it("drops rows that break rules, repeat a unique value or use a real domain", () => {
    const good = simpleRows(FIELDS, 2)
    const dup = [...good[1]!]
    dup[1] = good[0]![1]!
    const real = [...good[1]!]
    real[1] = "jan@gmail.com"
    const { valid, dropped } = checkRows(FIELDS, [good[0]!, dup, real, good[1]!, ["x"]])
    expect(valid).toEqual([good[0], good[1]])
    expect(dropped).toEqual([
      { row: 1, field: "email", rule: "unique" },
      { row: 2, field: "email", rule: "synthetic" },
      { row: 4, field: "", rule: "type" },
    ])
  })
})

describe("boundary and invalid sets", () => {
  const base = simpleRows(FIELDS, 1)[0]!

  it("computes two-value boundaries for lengths, numbers and dates", () => {
    const rows = boundaryRows(FIELDS, base)
    expect(rows.map((r) => [r.label, r.valid])).toEqual([
      ["name length 1", false],
      ["name length 2", true],
      ["name length 5", true],
      ["name length 6", false],
      ["qty = 0", false],
      ["qty = 1", true],
      ["qty = 99", true],
      ["qty = 100", false],
      ["price = 0.49", false],
      ["price = 0.50", true],
      ["born = 1999-12-31", false],
      ["born = 2000-01-01", true],
      ["born = 2008-12-31", true],
      ["born = 2009-01-01", false],
    ])
    expect(rows[4]!.values[2]).toBe("0")
    expect(rows[4]!.values[0]).toBe(base[0])
  })

  it("breaks one rule per row", () => {
    const rows = invalidRows(FIELDS, base)
    expect(rows.map((r) => `${r.field}:${r.rule}`)).toEqual([
      "name:required",
      "name:minLength",
      "name:maxLength",
      "email:required",
      "email:type",
      "qty:type",
      "qty:min",
      "qty:max",
      "price:type",
      "price:min",
      "born:type",
      "born:min",
      "born:max",
      "plan:required",
      "plan:values",
      "news:type",
      "code:pattern",
    ])
    for (const r of rows) {
      const i = FIELDS.findIndex((x) => x.name === r.field)
      expect(brokenRule(FIELDS[i]!, r.values[i]!)).toBe(r.rule)
      // Every other value stays valid.
      r.values.forEach((v, j) => j !== i && expect(brokenRule(FIELDS[j]!, v)).toBeNull())
    }
  })

  it("flags field definitions that cannot work", () => {
    expect(
      fieldProblems([
        f({ name: "a", type: "text", minLength: 5, maxLength: 2 }),
        f({ name: "A", type: "enum" }),
        f({ name: "", type: "integer", min: 3, max: 1 }),
        f({ name: "p", type: "text", pattern: "(" }),
      ]),
    ).toEqual([
      { index: 0, problem: "lengthRange" },
      { index: 1, problem: "duplicateName" },
      { index: 1, problem: "values" },
      { index: 2, problem: "name" },
      { index: 2, problem: "range" },
      { index: 3, problem: "pattern" },
    ])
  })
})

describe("exports", () => {
  const fields = FIELDS.slice(0, 3)
  const sets = buildSets(fields, [
    ["Ola", "ola@example.com", "5"],
    ["Jan", "jan@example.com", ""],
  ])

  it("writes typed JSON and CSV per set", () => {
    expect(JSON.parse(setToJson(fields, "valid", sets))).toEqual([
      { name: "Ola", email: "ola@example.com", qty: 5 },
      { name: "Jan", email: "jan@example.com", qty: null },
    ])
    const invalid = JSON.parse(setToJson(fields, "invalid", sets)) as { brokenRule: string }[]
    expect(invalid[0]).toEqual({
      case: "name empty",
      valid: false,
      brokenRule: "required",
      data: { name: null, email: "ola@example.com", qty: 5 },
    })
    expect(setToCsv(fields, "valid", sets)).toBe(
      "\uFEFFname,email,qty\r\nOla,ola@example.com,5\r\nJan,jan@example.com,\r\n",
    )
    expect(setToCsv(fields, "boundary", sets).split("\r\n")[1]).toBe(
      "name length 1,false,minLength,a,ola@example.com,5",
    )
    expect(Object.keys(JSON.parse(allSetsJson(fields, sets)) as object)).toEqual([
      "valid",
      "boundary",
      "invalid",
    ])
  })
})
