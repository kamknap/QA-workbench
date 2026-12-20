import type { Lang } from "@/i18n/core"
import type { BugReportDraft } from "@/lib/schemas"
import { exportLabels } from "./labels"

/** Jira wiki markup, ready to paste into a Jira description. */
export function bugReportToJiraMarkdown(r: BugReportDraft, lang: Lang = "en"): string {
  const l = exportLabels(lang)
  const lines = [
    `h3. ${r.title}`,
    "",
    `*${l.stepsToReproduce}*`,
    ...r.steps.map((s) => `# ${s}`),
    "",
    `*${l.expectedResult}*`,
    r.expected,
    "",
    `*${l.actualResult}*`,
    r.actual,
    "",
  ]
  if (r.environment) lines.push(`*${l.environment}:* ${r.environment}`)
  lines.push(
    `*${l.severity}:* ${l.severities[r.severity]} | *${l.priority}:* ${l.priorities[r.priority]}`,
  )
  return lines.join("\n")
}

/** Plain text, for chat tools and email. */
export function bugReportToPlainText(r: BugReportDraft, lang: Lang = "en"): string {
  const l = exportLabels(lang)
  const lines = [
    r.title,
    "",
    `${l.stepsToReproduce}:`,
    ...r.steps.map((s, i) => `${i + 1}. ${s}`),
    "",
    `${l.expected}: ${r.expected}`,
    `${l.actual}: ${r.actual}`,
  ]
  if (r.environment) lines.push(`${l.environment}: ${r.environment}`)
  lines.push(
    `${l.severity}: ${l.severities[r.severity]}, ${l.priority}: ${l.priorities[r.priority]}`,
  )
  return lines.join("\n")
}
