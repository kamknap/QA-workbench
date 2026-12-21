import type { Lang } from "@/i18n/core"
import { exportLabels } from "@/lib/format/labels"
import type { TestCase } from "@/lib/schemas"

/** One CSV field (RFC 4180): quoted when it holds a comma, quote or line break. */
export function csvField(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}

/**
 * Generic CSV, one row per step; the case's fields repeat on each of its rows so
 * the file can be filtered and sorted in a spreadsheet. Starts with a UTF-8 BOM
 * so spreadsheet apps read Polish letters correctly; CRLF line ends (RFC 4180).
 */
export function testCasesToCsv(cases: TestCase[], lang: Lang = "en"): string {
  const l = exportLabels(lang)
  const header = [
    l.key,
    l.title,
    l.requirements,
    l.type,
    l.technique,
    l.priority,
    l.status,
    l.tags,
    l.preconditions,
    l.step,
    l.action,
    l.data,
    l.expected,
  ]
  const rows = cases.flatMap((tc) => {
    const fields = [
      tc.key,
      tc.title,
      tc.requirementKeys.join(", "),
      l.types[tc.type],
      l.techniques[tc.technique],
      l.priorities[tc.priority],
      l.statuses[tc.status],
      tc.tags.join(", "),
      tc.preconditions,
    ]
    const steps = tc.steps.length > 0 ? tc.steps : [{ action: "", data: "", expected: "" }]
    return steps.map((s, i) => [...fields, String(i + 1), s.action, s.data, s.expected])
  })
  return "\uFEFF" + [header, ...rows].map((r) => r.map(csvField).join(",")).join("\r\n") + "\r\n"
}
