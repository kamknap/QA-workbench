/**
 * Scenario Generator logic (SPEC 5.2) kept out of React: form field rules to
 * the task's input, and generated cases to rows to save as drafts.
 */
import type { GeneratedTestCase } from "@shared/tasks.ts"
import type { FieldRule } from "@shared/test-design.ts"
import type { NewTestCase } from "@/lib/api"
import type { Requirement, TestCase } from "@/lib/schemas"

/** A field rule as the form holds it: text inputs, possibly incomplete. */
export interface FieldRuleForm {
  name: string
  kind: "range" | "values"
  min: string
  max: string
  /** Allowed values, comma separated. */
  values: string
}

export const emptyFieldRule = (): FieldRuleForm => ({
  name: "",
  kind: "range",
  min: "",
  max: "",
  values: "",
})

const toNumber = (s: string) => (s.trim() === "" ? NaN : Number(s.replace(",", ".")))

export const splitValues = (s: string) => [
  ...new Set(
    s
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean),
  ),
]

/** The rule to send, or null while it is incomplete or invalid (min > max, no values). */
export function parseFieldRule(r: FieldRuleForm): FieldRule | null {
  const name = r.name.trim()
  if (!name) return null
  if (r.kind === "values") {
    const values = splitValues(r.values)
    return values.length > 0 ? { name, kind: "values", values } : null
  }
  const min = toNumber(r.min)
  const max = toNumber(r.max)
  if (!Number.isFinite(min) || !Number.isFinite(max) || min > max) return null
  const decimals = Math.max(...[r.min, r.max].map((s) => s.split(/[.,]/)[1]?.length ?? 0))
  return decimals > 0
    ? { name, kind: "range", min, max, step: Number((10 ** -decimals).toFixed(decimals)) }
    : { name, kind: "range", min, max }
}

/** True when the rule has something typed but cannot be used yet. */
export const isIncomplete = (r: FieldRuleForm) =>
  parseFieldRule(r) === null && [r.name, r.min, r.max, r.values].some((v) => v.trim() !== "")

/** Generated cases become drafts linked to the requirements whose keys they name. */
export function generatedToNew(
  cases: GeneratedTestCase[],
  requirements: Pick<Requirement, "id" | "key">[],
): NewTestCase[] {
  const idOf = new Map(requirements.map((r) => [r.key, r.id]))
  return cases.map((c) => ({
    title: c.title,
    preconditions: c.preconditions,
    steps: c.steps,
    type: c.type,
    technique: c.technique,
    priority: c.priority,
    tags: c.tags,
    status: "draft",
    generated: true,
    rationale: c.rationale,
    requirementIds: c.requirementKeys.flatMap((k) => idOf.get(k) ?? []),
  }))
}

/**
 * The review list: generated drafts not reviewed yet, plus the cases handled in
 * this visit (accepted or added by hand), ordered by key.
 */
export function reviewList(cases: TestCase[], handled: ReadonlySet<string>): TestCase[] {
  return cases
    .filter((c) => (c.generated && c.status === "draft") || handled.has(c.id))
    .sort((a, b) => Number(a.key.slice(3)) - Number(b.key.slice(3)))
}
