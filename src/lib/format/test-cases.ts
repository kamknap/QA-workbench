import { TECHNIQUE_LABELS, type TestCase } from "@/lib/schemas"

const esc = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, " ")

/** Jira wiki markup for a list of test cases, one section per case with a steps table. */
export function testCasesToJiraMarkdown(cases: TestCase[]): string {
  return cases
    .map((tc) => {
      const meta = [
        `*Type:* ${tc.type}`,
        `*Technique:* ${TECHNIQUE_LABELS[tc.technique]}`,
        `*Priority:* ${tc.priority}`,
      ]
      if (tc.requirementKeys.length) meta.push(`*Requirements:* ${tc.requirementKeys.join(", ")}`)
      const lines = [`h3. ${tc.key}: ${tc.title}`, meta.join(" | ")]
      if (tc.preconditions) lines.push(`*Preconditions:* ${tc.preconditions}`)
      lines.push(
        "||#||Action||Data||Expected||",
        ...tc.steps.map(
          (s, i) =>
            `|${i + 1}|${esc(s.action) || " "}|${esc(s.data) || " "}|${esc(s.expected) || " "}|`,
        ),
      )
      return lines.join("\n")
    })
    .join("\n\n")
}
