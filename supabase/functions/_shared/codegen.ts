/**
 * Pure helpers for the Test Code Generator (SPEC 5.6), shared by the llm function
 * (checks on the model's answer) and the browser (saving, ZIP, display).
 */

/** Marker the model must put where a locator is unknown (no structure input). */
export const LOCATOR_PLACEHOLDER = "TODO_LOCATOR"

/**
 * A file path the generator may return: relative, lowercase snake_case folders and
 * names, `.py` only (requirements.txt is written by code, not by the model).
 */
export const CODE_PATH_RE = /^(?:[a-z0-9_]+\/){0,3}[a-z0-9_]+\.py$/

export interface CodeFile {
  path: string
  content: string
}

/** File name without folders. */
export const baseName = (path: string) => path.slice(path.lastIndexOf("/") + 1)

/** pytest collects `test_*.py` files. */
export const isTestFile = (path: string) => /^test_[a-z0-9_]*\.py$/.test(baseName(path))

/** Problems with the set of paths: bad shape, duplicates, no test file. Empty when fine. */
export function pathProblems(files: CodeFile[]): string[] {
  const problems: string[] = []
  const seen = new Set<string>()
  for (const f of files) {
    if (!CODE_PATH_RE.test(f.path)) problems.push(`invalid path "${f.path}"`)
    if (seen.has(f.path)) problems.push(`duplicate path "${f.path}"`)
    seen.add(f.path)
  }
  if (!files.some((f) => isTestFile(f.path))) problems.push("no test_*.py file")
  return problems
}

/** data-testid values the code locates with Playwright's get_by_test_id("…"). */
export function usedTestIds(code: string): string[] {
  const ids = [...code.matchAll(/get_by_test_id\(\s*(["'])(.+?)\1/g)].map((m) => m[2]!)
  return [...new Set(ids)]
}

/** Test ids used in the files that the pasted structure does not contain. */
export function unknownTestIds(files: CodeFile[], structure: string): string[] {
  const ids = files.flatMap((f) => usedTestIds(f.content))
  return [...new Set(ids)].filter((id) => !structure.includes(id))
}
