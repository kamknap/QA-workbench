import {
  boundaryRows,
  checkRows,
  type DataRow,
  type DesignedRow,
  type FieldDef,
  invalidRows,
  rowObject,
  simpleRows,
} from "@shared/testdata.ts"
import { csvField } from "@/lib/exporters"

export * from "@shared/testdata.ts"

export type SetName = "valid" | "boundary" | "invalid"

export interface DataSets {
  valid: DataRow[]
  boundary: DesignedRow[]
  invalid: DesignedRow[]
}

/**
 * The three sets for the fields: valid rows (from the model, or code when AI is
 * off), and boundary and invalid rows built in code around the first valid row.
 */
export function buildSets(fields: FieldDef[], validRows: DataRow[]): DataSets {
  const base = validRows[0] ?? simpleRows(fields, 1)[0]!
  return {
    valid: validRows,
    boundary: boundaryRows(fields, base),
    invalid: invalidRows(fields, base),
  }
}

/** Code-only valid rows (confidential projects): simple values that meet every rule. */
export function codeOnlyRows(fields: FieldDef[], count: number): DataRow[] {
  return checkRows(fields, simpleRows(fields, count)).valid
}

/** Fields whose rules code cannot meet with a simple value (usually a pattern). */
export const unmetFields = (fields: FieldDef[]) =>
  fields.filter((f, i) => f.required && simpleRows(fields, 1)[0]![i] === "").map((f) => f.name)

export function setToJson(fields: FieldDef[], set: SetName, sets: DataSets): string {
  const rows =
    set === "valid"
      ? sets.valid.map((r) => rowObject(fields, r))
      : sets[set].map((r) => ({
          case: r.label,
          valid: r.valid,
          ...(r.rule ? { brokenRule: r.rule } : {}),
          data: rowObject(fields, r.values),
        }))
  return JSON.stringify(rows, null, 2) + "\n"
}

/** CSV with one column per field; boundary and invalid sets lead with case, valid and rule. */
export function setToCsv(fields: FieldDef[], set: SetName, sets: DataSets): string {
  const head = fields.map((f) => f.name)
  const lines =
    set === "valid"
      ? [head, ...sets.valid]
      : [
          ["case", "valid", "broken_rule", ...head],
          ...sets[set].map((r) => [r.label, String(r.valid), r.rule ?? "", ...r.values]),
        ]
  // UTF-8 BOM so spreadsheet apps read Polish letters; CRLF line ends (RFC 4180).
  return "\uFEFF" + lines.map((l) => l.map(csvField).join(",")).join("\r\n") + "\r\n"
}

/** All three sets in one JSON document. */
export function allSetsJson(fields: FieldDef[], sets: DataSets): string {
  const parse = (s: SetName) => JSON.parse(setToJson(fields, s, sets)) as unknown
  return (
    JSON.stringify(
      { valid: parse("valid"), boundary: parse("boundary"), invalid: parse("invalid") },
      null,
      2,
    ) + "\n"
  )
}
