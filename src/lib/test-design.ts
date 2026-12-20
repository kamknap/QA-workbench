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
