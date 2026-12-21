/**
 * ISTQB test design helpers computed in code (SPEC 5.2): the model receives these
 * values as fixed input instead of inventing them.
 */

export interface NumericRule {
  min: number
  max: number
  /** Smallest step between valid values (1 for integers). */
  step?: number
}

/** Two-value boundary value analysis: each boundary and its nearest invalid neighbour. */
export function boundaryValues({ min, max, step = 1 }: NumericRule): number[] {
  if (min > max) throw new Error("min must not be greater than max")
  const round = (n: number) => Number(n.toFixed(10))
  const values = [min - step, min, max, max + step].map(round)
  return [...new Set(values)]
}

/** Three-value BVA: boundary, and its neighbours on both sides. */
export function boundaryValues3({ min, max, step = 1 }: NumericRule): number[] {
  if (min > max) throw new Error("min must not be greater than max")
  const round = (n: number) => Number(n.toFixed(10))
  const values = [min - step, min, min + step, max - step, max, max + step].map(round)
  return [...new Set(values)].sort((a, b) => a - b)
}

export interface Partition {
  label: string
  valid: boolean
  representative: number | string
}

/** Equivalence partitions for a numeric range, with a representative value each. */
export function equivalencePartitions({ min, max, step = 1 }: NumericRule): Partition[] {
  if (min > max) throw new Error("min must not be greater than max")
  const mid = Math.round((min + max) / 2 / step) * step
  return [
    { label: `< ${min}`, valid: false, representative: min - step * 5 },
    { label: `${min}–${max}`, valid: true, representative: mid },
    { label: `> ${max}`, valid: false, representative: max + step * 5 },
    { label: "not a number", valid: false, representative: "abc" },
  ]
}

/** Partition labels the UI translates; kept in English in prompts. */
export const NOT_IN_LIST = "not in the list"
export const EMPTY_VALUE = "empty"

/** Equivalence partitions for a field with a closed list of allowed values. */
export function valuePartitions(values: string[]): Partition[] {
  const allowed = [...new Set(values.map((v) => v.trim()).filter(Boolean))]
  if (allowed.length === 0) throw new Error("at least one allowed value is needed")
  let other = "other"
  while (allowed.includes(other)) other += "_x"
  return [
    ...allowed.map((v) => ({ label: v, valid: true, representative: v })),
    { label: NOT_IN_LIST, valid: false, representative: other },
    { label: EMPTY_VALUE, valid: false, representative: "" },
  ]
}

/** A field rule from the Scenario Generator (SPEC 5.2). */
export type FieldRule =
  | { name: string; kind: "range"; min: number; max: number; step?: number }
  | { name: string; kind: "values"; values: string[] }

export interface FieldDesign {
  name: string
  /** Empty for value lists: BVA needs an ordered range. */
  boundaryValues: number[]
  partitions: Partition[]
}

/** BVA and EP values for one field rule, computed in code. */
export function designValues(rule: FieldRule): FieldDesign {
  if (rule.kind === "values") {
    return { name: rule.name, boundaryValues: [], partitions: valuePartitions(rule.values) }
  }
  return {
    name: rule.name,
    boundaryValues: boundaryValues(rule),
    partitions: equivalencePartitions(rule),
  }
}

const show = (v: number | string) => (v === "" ? '""' : String(v))

/** Plain-text block for the prompt: one field per paragraph. */
export function designText(designs: FieldDesign[]): string {
  return designs
    .map((d) =>
      [
        `Field: ${d.name}`,
        d.boundaryValues.length > 0 && `Boundary values: ${d.boundaryValues.join(", ")}`,
        "Equivalence partitions:",
        ...d.partitions.map(
          (p) => `- ${p.label} (${p.valid ? "valid" : "invalid"}): ${show(p.representative)}`,
        ),
      ]
        .filter(Boolean)
        .join("\n"),
    )
    .join("\n\n")
}
