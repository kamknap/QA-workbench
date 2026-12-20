import type { Lang } from "@/i18n/core"
import type { TestCase } from "@/lib/schemas"
import { exportLabels } from "./labels"

const esc = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, " ")

/** Jira wiki markup for a list of test cases, one section per case with a steps table. */
export function testCasesToJiraMarkdown(cases: TestCase[], lang: Lang = "en"): string {
  const l = exportLabels(lang)
  return cases
    .map((tc) => {
      const meta = [
        `*${l.type}:* ${l.types[tc.type]}`,
        `*${l.technique}:* ${l.techniques[tc.technique]}`,
        `*${l.priority}:* ${l.priorities[tc.priority]}`,
      ]
      if (tc.requirementKeys.length)
        meta.push(`*${l.requirements}:* ${tc.requirementKeys.join(", ")}`)
      const lines = [`h3. ${tc.key}: ${tc.title}`, meta.join(" | ")]
      if (tc.preconditions) lines.push(`*${l.preconditions}:* ${tc.preconditions}`)
      lines.push(
        `||#||${l.action}||${l.data}||${l.expected}||`,
        ...tc.steps.map(
          (s, i) =>
            `|${i + 1}|${esc(s.action) || " "}|${esc(s.data) || " "}|${esc(s.expected) || " "}|`,
        ),
      )
      return lines.join("\n")
    })
    .join("\n\n")
}
