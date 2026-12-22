/**
 * Requirement Reviewer logic kept out of React (SPEC 5.5): texts to copy or
 * save, quote highlighting and the latest score per requirement.
 */
import type { AcceptanceCriterion, ReviewIssue } from "@shared/tasks.ts"
import { findQuote } from "@shared/quotes.ts"
import type { Lang } from "@/i18n/core"
import type { ReviewScore } from "@/lib/api"
import { exportLabels } from "@/lib/format/labels"
import type { Requirement } from "@/lib/schemas"

export { findQuote }

/** The text a saved requirement is reviewed as. */
export const requirementText = (r: Pick<Requirement, "title" | "body">) =>
  [r.title.trim(), r.body.trim()].filter(Boolean).join("\n\n")

/** Numbered questions for the client, in the review's output language. */
export const questionsText = (issues: ReviewIssue[]) =>
  issues.map((i, n) => `${n + 1}. ${i.questionForClient}`).join("\n")

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)

/** "Given …, when …, then …" in the output language. */
export function criterionText(c: AcceptanceCriterion, lang: Lang = "en"): string {
  const g = exportLabels(lang).gherkin
  return `${g.given} ${c.given}, ${lower(g.when)} ${c.when}, ${lower(g.then)} ${c.then}`
}

const criteriaHeading = (lang: Lang) =>
  lang === "pl" ? "Kryteria akceptacji:" : "Acceptance criteria:"

/** The body with the criteria added as a list under a heading. */
export function appendCriteria(body: string, criteria: AcceptanceCriterion[], lang: Lang = "en") {
  if (criteria.length === 0) return body
  const list = [criteriaHeading(lang), ...criteria.map((c) => `- ${criterionText(c, lang)}`)]
  return [body.trimEnd(), list.join("\n")].filter(Boolean).join("\n\n")
}

/** A requirement from pasted text: the first line is the title (at most 200 chars). */
export function requirementFromText(
  text: string,
  criteria: AcceptanceCriterion[],
  lang: Lang = "en",
): { title: string; body: string } {
  const lines = text.trim().split(/\r?\n/)
  const first = lines.shift()!.trim()
  const title = first.length > 200 ? `${first.slice(0, 199).trimEnd()}…` : first
  const rest = first.length > 200 ? [first, ...lines] : lines
  return { title, body: appendCriteria(rest.join("\n").trim(), criteria, lang) }
}

export interface Segment {
  text: string
  /** Index of the issue whose quote this is, or null for plain text. */
  issue: number | null
}

/**
 * The text split into plain and quoted parts, in order. Quotes that are not found
 * or overlap an earlier one stay plain text.
 */
export function highlightSegments(text: string, issues: Pick<ReviewIssue, "quote">[]): Segment[] {
  const ranges = issues
    .map((i, n) => (i.quote ? { ...findQuote(text, i.quote), issue: n } : null))
    .filter((r): r is { start: number; end: number; issue: number } => !!r && r.start !== undefined)
    .sort((a, b) => a.start - b.start || a.issue - b.issue)
  const out: Segment[] = []
  let at = 0
  for (const r of ranges) {
    if (r.start < at) continue
    if (r.start > at) out.push({ text: text.slice(at, r.start), issue: null })
    out.push({ text: text.slice(r.start, r.end), issue: r.issue })
    at = r.end
  }
  if (at < text.length) out.push({ text: text.slice(at), issue: null })
  return out
}

/** The newest score of each reviewed requirement. */
export function latestScores(scores: ReviewScore[]): Map<string, number> {
  const out = new Map<string, { score: number; at: string }>()
  for (const s of scores) {
    const prev = out.get(s.requirementId)
    if (!prev || s.createdAt > prev.at)
      out.set(s.requirementId, { score: s.score, at: s.createdAt })
  }
  return new Map([...out].map(([id, v]) => [id, v.score]))
}
