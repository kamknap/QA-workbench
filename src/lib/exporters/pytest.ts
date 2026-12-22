import type { Lang } from "@/i18n/core"
import { exportLabels } from "@/lib/format/labels"
import type { TestCase } from "@/lib/schemas"

/** ASCII snake_case identifier part: "Kod rabatowy – zły!" → "kod_rabatowy_zly". */
export function pyIdent(s: string, max = 60): string {
  return (
    s
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[łŁ]/g, "l")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, max)
      .replace(/_+$/g, "") || "case"
  )
}

const docstring = (s: string) => `"""${s.replace(/\\/g, "\\\\").replace(/"""/g, '\\"\\"\\"')}"""`
const comment = (s: string) => s.replace(/\r?\n/g, " ")

function testFunction(tc: TestCase, lang: Lang, indent: string): string {
  const l = exportLabels(lang)
  const lines = [
    `def test_${pyIdent(tc.key, 20)}_${pyIdent(tc.title)}(${indent ? "self" : ""}):`,
    `    ${docstring(`${tc.key}: ${tc.title}`)}`,
  ]
  if (tc.preconditions) lines.push(`    # ${l.preconditions}: ${comment(tc.preconditions)}`)
  tc.steps.forEach((s, i) => {
    const parts = [`${i + 1}. ${comment(s.action)}`]
    if (s.data) parts.push(`${l.data}: ${comment(s.data)}`)
    if (s.expected) parts.push(`${l.expected}: ${comment(s.expected)}`)
    lines.push(`    # ${parts.join(" | ")}`)
  })
  lines.push('    pytest.skip("not implemented")')
  return lines.map((x) => indent + x).join("\n")
}

/**
 * A pytest skeleton (SPEC 5.4): one test per case, steps as comments, each test
 * skipped until written. Cases are grouped in a class per first requirement.
 */
export function testCasesToPytest(cases: TestCase[], lang: Lang = "en"): string {
  const groups = new Map<string, TestCase[]>()
  for (const tc of cases) {
    const key = tc.requirementKeys[0] ?? ""
    groups.set(key, [...(groups.get(key) ?? []), tc])
  }
  const blocks = [...groups.entries()]
    .sort(([a], [b]) =>
      a === "" ? 1 : b === "" ? -1 : a.localeCompare(b, "en", { numeric: true }),
    )
    .map(([key, list]) =>
      key === ""
        ? list.map((tc) => testFunction(tc, lang, "")).join("\n\n\n")
        : [
            `class Test${key.replace(/[^A-Za-z0-9]/g, "")}:`,
            `    ${docstring(key)}`,
            "",
            list.map((tc) => testFunction(tc, lang, "    ")).join("\n\n"),
          ].join("\n"),
    )
  return ["import pytest", "", "", blocks.join("\n\n\n"), ""].join("\n")
}
