/** Next free key in a `PREFIX-n` series, ignoring keys in other formats (e.g. Jira keys). */
export function nextKey(existing: string[], prefix: string, pad = 0): string {
  const re = new RegExp(`^${prefix}-(\\d+)$`, "i")
  const max = existing.reduce((m, k) => {
    const n = re.exec(k.trim())?.[1]
    return n ? Math.max(m, Number(n)) : m
  }, 0)
  return `${prefix}-${String(max + 1).padStart(pad, "0")}`
}

export const nextRequirementKey = (existing: string[]) => nextKey(existing, "REQ")
export const nextTestCaseKey = (existing: string[]) => nextKey(existing, "TC", 3)
export const nextBugKey = (existing: string[]) => nextKey(existing, "BUG")
