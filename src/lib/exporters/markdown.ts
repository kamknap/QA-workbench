import type { Lang } from "@/i18n/core"
import { exportLabels } from "@/lib/format/labels"
import type { TestCase } from "@/lib/schemas"

const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\r?\n/g, "<br>") || " "

/** Markdown (GitHub flavoured) file: a heading, a metadata list and a steps table per case. */
export function testCasesToMarkdown(cases: TestCase[], lang: Lang = "en"): string {
  const l = exportLabels(lang)
  const sections = cases.map((tc) => {
    const meta = [
      `- **${l.type}:** ${l.types[tc.type]}`,
      `- **${l.technique}:** ${l.techniques[tc.technique]}`,
      `- **${l.priority}:** ${l.priorities[tc.priority]}`,
      `- **${l.status}:** ${l.statuses[tc.status]}`,
    ]
    if (tc.requirementKeys.length)
      meta.push(`- **${l.requirements}:** ${tc.requirementKeys.join(", ")}`)
    if (tc.tags.length) meta.push(`- **${l.tags}:** ${tc.tags.join(", ")}`)
    if (tc.preconditions) meta.push(`- **${l.preconditions}:** ${tc.preconditions}`)
    return [
      `## ${tc.key}: ${tc.title}`,
      "",
      ...meta,
      "",
      `| # | ${l.action} | ${l.data} | ${l.expected} |`,
      "| --- | --- | --- | --- |",
      ...tc.steps.map(
        (s, i) => `| ${i + 1} | ${cell(s.action)} | ${cell(s.data)} | ${cell(s.expected)} |`,
      ),
    ].join("\n")
  })
  return [`# ${l.testCases}`, ...sections].join("\n\n") + "\n"
}
