import type { RequirementSuggestion } from "@shared/tasks.ts"

/** Case-, space- and punctuation-insensitive form of a title, for duplicate checks. */
export const normalizeTitle = (title: string) =>
  title
    .toLocaleLowerCase()
    .replace(/[\p{P}\p{S}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim()

/**
 * Suggestions from a batch that are not already known (existing requirements,
 * suggestions shown in this session, ones still queued) and not repeated
 * within the batch itself. The model is told to skip those, but code checks it.
 */
export function freshSuggestions(
  batch: RequirementSuggestion[],
  known: string[],
): RequirementSuggestion[] {
  const seen = new Set(known.map(normalizeTitle))
  const out: RequirementSuggestion[] = []
  for (const s of batch) {
    const n = normalizeTitle(s.title)
    if (!n || seen.has(n)) continue
    seen.add(n)
    out.push(s)
  }
  return out
}
