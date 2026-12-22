/**
 * Finding the model's quotes in the reviewed text (SPEC 5.5). Shared by the llm
 * function (a quote that is not in the text makes the answer invalid) and the
 * browser (highlighting). Differences in whitespace, letter case and quote
 * characters are ignored.
 */

const fold = (ch: string) =>
  ch === "\u2018" || ch === "\u2019" || ch === "\u201A" || ch === "`"
    ? "'"
    : ch === "\u201C" || ch === "\u201D" || ch === "\u201E"
      ? '"'
      : ch === "\u2013" || ch === "\u2014"
        ? "-"
        : ch.toLowerCase()

/** The text folded for comparison, with the index of each folded char in the original. */
function normalize(text: string): { chars: string; index: number[] } {
  let chars = ""
  const index: number[] = []
  let space = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!
    if (/\s/.test(ch)) {
      space = chars.length > 0
      continue
    }
    if (space) {
      chars += " "
      index.push(i)
      space = false
    }
    chars += fold(ch)
    index.push(i)
  }
  return { chars, index }
}

/** Start and end (exclusive) of the quote in the text, or null when it is not there. */
export function findQuote(text: string, quote: string): { start: number; end: number } | null {
  const t = normalize(text)
  const exact = normalize(quote).chars.trim()
  // Models often wrap a quote in quotation marks or end it with a period.
  const trimmed = exact.replace(/^["']+|["'.…]+$/g, "").trim()
  for (const q of [exact, trimmed]) {
    if (!q) continue
    const at = t.chars.indexOf(q)
    if (at >= 0) return { start: t.index[at]!, end: t.index[at + q.length - 1]! + 1 }
  }
  return null
}
