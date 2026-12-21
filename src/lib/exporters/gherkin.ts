import type { Lang } from "@/i18n/core"
import { exportLabels } from "@/lib/format/labels"
import type { Requirement, TestCase } from "@/lib/schemas"

const line = (s: string) => s.replace(/\s*\r?\n\s*/g, " ").trim()
const tag = (s: string) => "@" + line(s).replace(/^@+/, "").replace(/\s+/g, "-")
const tableCell = (s: string) => line(s).replace(/\\/g, "\\\\").replace(/\|/g, "\\|")
const keyNumber = (key: string) => Number(key.slice(key.indexOf("-") + 1)) || 0
const OUTLINE_TECHNIQUES = new Set(["boundary_value_analysis", "equivalence_partitioning"])

/** Cases that differ only in step data and expected results can share a Scenario Outline. */
const outlineSignature = (tc: TestCase) =>
  OUTLINE_TECHNIQUES.has(tc.technique)
    ? JSON.stringify([tc.technique, line(tc.preconditions), tc.steps.map((s) => line(s.action))])
    : null

function table(rows: string[][], indent: string): string[] {
  const cells = rows.map((r) => r.map(tableCell))
  const widths = cells[0]!.map((_, c) => Math.max(...cells.map((r) => r[c]!.length)))
  return cells.map((r) => `${indent}| ${r.map((v, c) => v.padEnd(widths[c]!)).join(" | ")} |`)
}

/**
 * Gherkin `.feature` text (SPEC 5.4): one Feature per requirement, a Scenario per
 * case, and a Scenario Outline with Examples for boundary value and equivalence
 * partition cases that share their actions. A case linked to several requirements
 * goes under the first one and is tagged with all of them. Polish output uses the
 * official Polish keywords with a `# language: pl` header.
 */
export function testCasesToGherkin(
  cases: TestCase[],
  requirements: Pick<Requirement, "key" | "title">[],
  lang: Lang = "en",
): string {
  const l = exportLabels(lang)
  const g = l.gherkin
  const titleOf = new Map(requirements.map((r) => [r.key, r.title]))
  const sortedKeys = (tc: TestCase) =>
    [...tc.requirementKeys].sort((a, b) => keyNumber(a) - keyNumber(b))

  // Group cases by feature (first linked requirement; "" = no requirement).
  const features = new Map<string, TestCase[]>()
  for (const tc of [...cases].sort((a, b) => keyNumber(a.key) - keyNumber(b.key))) {
    const key = sortedKeys(tc)[0] ?? ""
    features.set(key, [...(features.get(key) ?? []), tc])
  }
  const order = [...features.keys()].sort((a, b) =>
    a === "" ? 1 : b === "" ? -1 : keyNumber(a) - keyNumber(b),
  )

  const stepLines = (
    tc: TestCase,
    data: (i: number) => string,
    expected: (i: number) => string,
  ) => {
    const out: string[] = []
    if (line(tc.preconditions)) out.push(`    ${g.given} ${line(tc.preconditions)}`)
    tc.steps.forEach((s, i) => {
      const d = data(i)
      out.push(`    ${g.when} ${line(s.action)}${d ? ` "${d}"` : ""}`)
      if (expected(i)) out.push(`    ${g.then} ${expected(i)}`)
    })
    return out
  }
  const tagsOf = (group: TestCase[]) =>
    [...new Set(group.flatMap((tc) => [tc.key, ...sortedKeys(tc), ...tc.tags]).map(tag))].join(" ")

  const blocks: string[] = lang === "en" ? [] : [`# language: ${lang}`]
  for (const fk of order) {
    const featureCases = features.get(fk)!
    const name = fk ? `${fk}: ${line(titleOf.get(fk) ?? "")}`.replace(/: $/, "") : l.unlinked
    const out = [`${g.feature}: ${name}`]

    const groups = new Map<string, TestCase[]>()
    const scenarios: TestCase[][] = []
    for (const tc of featureCases) {
      const sig = outlineSignature(tc)
      if (sig && groups.has(sig)) {
        groups.get(sig)!.push(tc)
        continue
      }
      const group = [tc]
      if (sig) groups.set(sig, group)
      scenarios.push(group)
    }

    for (const group of scenarios) {
      const first = group[0]!
      out.push("", `  ${tagsOf(group)}`)
      if (group.length === 1) {
        out.push(
          `  ${g.scenario}: ${first.key} ${line(first.title)}`,
          ...stepLines(
            first,
            (i) => line(first.steps[i]!.data),
            (i) => line(first.steps[i]!.expected),
          ),
        )
        continue
      }
      // Columns only for the step values that change between the cases.
      const varies = (pick: (tc: TestCase, i: number) => string) => (i: number) =>
        new Set(group.map((tc) => line(pick(tc, i)))).size > 1
      const dataVaries = varies((tc, i) => tc.steps[i]!.data)
      const expVaries = varies((tc, i) => tc.steps[i]!.expected)
      const columns: { name: string; value: (tc: TestCase) => string }[] = [
        { name: "key", value: (tc) => tc.key },
        { name: "title", value: (tc) => tc.title },
      ]
      first.steps.forEach((_, i) => {
        if (dataVaries(i)) columns.push({ name: `data_${i + 1}`, value: (tc) => tc.steps[i]!.data })
        if (expVaries(i))
          columns.push({ name: `expected_${i + 1}`, value: (tc) => tc.steps[i]!.expected })
      })
      out.push(
        `  ${g.outline}: ${l.techniques[first.technique]}: ${line(first.steps[0]?.action ?? "")}`,
        ...stepLines(
          first,
          (i) => (dataVaries(i) ? `<data_${i + 1}>` : line(first.steps[i]!.data)),
          (i) => (expVaries(i) ? `<expected_${i + 1}>` : line(first.steps[i]!.expected)),
        ),
        "",
        `    ${g.examples}:`,
        ...table(
          [columns.map((c) => c.name), ...group.map((tc) => columns.map((c) => c.value(tc)))],
          "      ",
        ),
      )
    }
    blocks.push(out.join("\n"))
  }
  return blocks.join("\n\n") + "\n"
}
