/**
 * Pure helpers for the Test Code Generator (SPEC 5.6), shared by the llm function
 * (checks on the model's answer) and the browser (saving, ZIP, display).
 */

/** What the code drives: one framework per target (SPEC 5.6). */
export const CODEGEN_TARGETS = ["web", "windows", "electron", "android", "ios"] as const
export type CodegenTarget = (typeof CODEGEN_TARGETS)[number]
export type Framework = "playwright" | "pywinauto" | "appium"
export type Platform = "web" | "desktop" | "mobile"

export const TARGET_INFO: Record<CodegenTarget, { platform: Platform; framework: Framework }> = {
  web: { platform: "web", framework: "playwright" },
  // Playwright for Python has no Electron API: the app is started with a remote
  // debugging port and driven over CDP (BrowserType.connect_over_cdp).
  electron: { platform: "desktop", framework: "playwright" },
  windows: { platform: "desktop", framework: "pywinauto" },
  android: { platform: "mobile", framework: "appium" },
  ios: { platform: "mobile", framework: "appium" },
}

/** The target a project starts with: its platform's first. */
const DEFAULT_TARGET: Record<Platform, CodegenTarget> = {
  web: "web",
  desktop: "windows",
  mobile: "android",
}
export const defaultTarget = (platform: Platform): CodegenTarget => DEFAULT_TARGET[platform]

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

const quoted = (prefix: string) => new RegExp(`${prefix}\\s*(["'])(.+?)\\1`, "g")

/**
 * Element ids the code locates by, for the target's framework: data-testid
 * (Playwright get_by_test_id), AutomationId (pywinauto auto_id=) or accessibility
 * id / resource-id (Appium).
 */
const ID_PATTERNS: Record<Framework, RegExp[]> = {
  playwright: [quoted("get_by_test_id\\(")],
  pywinauto: [quoted("auto_id\\s*=")],
  appium: [quoted("AppiumBy\\.ACCESSIBILITY_ID\\s*,"), quoted("AppiumBy\\.ID\\s*,")],
}

export function usedIds(code: string, framework: Framework = "playwright"): string[] {
  const ids = ID_PATTERNS[framework].flatMap((re) => [...code.matchAll(re)].map((m) => m[2]!))
  return [...new Set(ids)]
}

/** Ids used in the files that the pasted structure does not contain. */
export function unknownIds(
  files: CodeFile[],
  structure: string,
  framework: Framework = "playwright",
): string[] {
  const ids = files.flatMap((f) => usedIds(f.content, framework))
  return [...new Set(ids)].filter((id) => !structure.includes(id))
}
