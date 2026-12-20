import type { BugReportDraft } from "@/lib/schemas"

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Jira wiki markup, ready to paste into a Jira description. */
export function bugReportToJiraMarkdown(r: BugReportDraft): string {
  const lines = [
    `h3. ${r.title}`,
    "",
    "*Steps to reproduce*",
    ...r.steps.map((s) => `# ${s}`),
    "",
    "*Expected result*",
    r.expected,
    "",
    "*Actual result*",
    r.actual,
    "",
  ]
  if (r.environment) lines.push(`*Environment:* ${r.environment}`)
  lines.push(`*Severity:* ${cap(r.severity)} | *Priority:* ${cap(r.priority)}`)
  return lines.join("\n")
}

/** Plain text, for chat tools and email. */
export function bugReportToPlainText(r: BugReportDraft): string {
  const lines = [
    r.title,
    "",
    "Steps to reproduce:",
    ...r.steps.map((s, i) => `${i + 1}. ${s}`),
    "",
    `Expected: ${r.expected}`,
    `Actual: ${r.actual}`,
  ]
  if (r.environment) lines.push(`Environment: ${r.environment}`)
  lines.push(`Severity: ${cap(r.severity)}, Priority: ${cap(r.priority)}`)
  return lines.join("\n")
}
