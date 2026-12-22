/**
 * Test Code Generator helpers (SPEC 5.6) that need no AI: requirements.txt,
 * the full file set, ZIP download, HTML cleanup before sending and how to run.
 */
import { strToU8, zipSync } from "fflate"
import type { CodeFile, CodegenTarget, Framework } from "@shared/codegen.ts"

/**
 * Minimum versions checked on PyPI on 2026-12-22: pytest 9.2, pytest-playwright 0.10,
 * pywinauto 0.6.9, Appium-Python-Client 6.7.
 */
const REQUIREMENTS: Record<Framework, string[]> = {
  playwright: ["pytest>=9.2", "pytest-playwright>=0.10"],
  pywinauto: ["pytest>=9.2", "pywinauto>=0.6.9"],
  appium: ["pytest>=9.2", "Appium-Python-Client>=6.7"],
}

export const requirementsTxt = (framework: Framework) => REQUIREMENTS[framework].join("\n") + "\n"

/** The model's files plus requirements.txt, folders first, then by path. */
export function withRequirements(files: CodeFile[], framework: Framework): CodeFile[] {
  const all = [
    ...files.filter((f) => f.path !== "requirements.txt"),
    { path: "requirements.txt", content: requirementsTxt(framework) },
  ]
  const depth = (p: string) => p.split("/").length
  return all.sort((a, b) => depth(b.path) - depth(a.path) || a.path.localeCompare(b.path))
}

/** A ZIP archive of the files, each under `root/`. */
export function zipFiles(files: CodeFile[], root: string): Uint8Array {
  return zipSync(Object.fromEntries(files.map((f) => [`${root}/${f.path}`, strToU8(f.content)])), {
    level: 6,
  })
}

const DROP_ELEMENTS =
  "head, script, style, noscript, template, link, meta, iframe, object, embed, canvas, video, audio, picture source, [hidden], [aria-hidden='true']"
const KEEP_DATA = /^data-(testid|test|qa|cy|test-id)$/
/** Attributes a locator can use; everything else (classes, styles, handlers) goes. */
const KEEP_ATTRS = new Set([
  "id",
  "name",
  "type",
  "role",
  "for",
  "placeholder",
  "title",
  "alt",
  "href",
  "value",
  "disabled",
  "checked",
  "selected",
  "readonly",
  "required",
  "multiple",
  "contenteditable",
  "label",
])
const KEEP_ARIA =
  /^aria-(label|labelledby|checked|selected|expanded|pressed|disabled|current|invalid|required)$/
/** Wrappers that carry nothing for locators once their attributes are gone. */
const UNWRAP = new Set([
  "DIV",
  "SPAN",
  "SECTION",
  "ARTICLE",
  "MAIN",
  "FONT",
  "B",
  "I",
  "EM",
  "STRONG",
  "SMALL",
])
const MAX_TEXT = 80
const MAX_ATTR = 120

/** How many items of a repeated list stay; the rest become one comment. */
const KEEP_REPEATS = 3

/** Same tag, same locator attributes (values of test ids and roles included), same child tags. */
const shapeOf = (el: Element): string =>
  [
    el.tagName,
    ...[...el.attributes]
      .filter((a) => a.name !== "id" && !a.name.startsWith("aria-label"))
      .map((a) => (KEEP_DATA.test(a.name) || a.name === "role" ? `${a.name}=${a.value}` : a.name))
      .sort(),
    "|",
    ...[...el.children].map((c) => c.tagName),
  ].join(" ")

/**
 * Lists (feeds, table rows, menus) repeat one shape many times; locators need
 * only a few of them. Keeps the first items of each run and leaves a comment
 * with the number removed.
 */
function collapseRepeats(root: Element) {
  for (const parent of [root, ...root.querySelectorAll("*")]) {
    let run: Element[] = []
    const flush = () => {
      if (run.length > KEEP_REPEATS) {
        const extra = run.slice(KEEP_REPEATS)
        extra[0]!.before(
          parent.ownerDocument.createComment(` ${extra.length} more like the above `),
        )
        extra.forEach((el) => el.remove())
      }
      run = []
    }
    for (const child of [...parent.children]) {
      if (run.length > 0 && shapeOf(child) !== shapeOf(run[0]!)) flush()
      run.push(child)
    }
    flush()
  }
}

const keepAttr = (name: string) =>
  KEEP_ATTRS.has(name) || KEEP_ARIA.test(name) || KEEP_DATA.test(name)

/**
 * Shrinks pasted HTML to what locators need, so a whole page fits the limit:
 * drops scripts, styles, comments, hidden parts and media; keeps only attributes
 * a locator can use (ids, names, roles, labels, test ids; never classes or
 * styles); unwraps bare div/span wrappers; shortens long texts and values; empties
 * SVGs; keeps only the first items of long repeated lists. Returns the cleaned HTML.
 */
export function cleanHtml(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html")
  const body = doc.body
  body.querySelectorAll(DROP_ELEMENTS).forEach((el) => el.remove())
  body.querySelectorAll("svg").forEach((svg) => svg.replaceChildren())
  const walker = doc.createTreeWalker(body, NodeFilter.SHOW_COMMENT | NodeFilter.SHOW_TEXT)
  const comments: Node[] = []
  while (walker.nextNode()) {
    const node = walker.currentNode
    if (node.nodeType === Node.COMMENT_NODE) comments.push(node)
    else {
      const text = (node.nodeValue ?? "").replace(/\s+/g, " ")
      node.nodeValue = text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT).trimEnd()}…` : text
    }
  }
  comments.forEach((c) => c.parentNode?.removeChild(c))
  for (const el of [...body.querySelectorAll("*")]) {
    for (const { name, value } of [...el.attributes]) {
      if (!keepAttr(name) || value.startsWith("data:") || value.startsWith("javascript:")) {
        el.removeAttribute(name)
      } else if (value.length > MAX_ATTR && name !== "id" && !name.startsWith("data-")) {
        el.setAttribute(name, `${value.slice(0, MAX_ATTR)}…`)
      }
    }
  }
  // Deepest first, so a chain of bare wrappers collapses into its content.
  for (const el of [...body.querySelectorAll("*")].reverse()) {
    if (UNWRAP.has(el.tagName) && el.attributes.length === 0) el.replaceWith(...el.childNodes)
  }
  collapseRepeats(body)
  return body.innerHTML
    .replace(/>\s+</g, "> <")
    .replace(/\s{2,}/g, " ")
    .replace(/> </g, ">\n<")
    .trim()
}

/** Structure inputs that are HTML and get cleaned before sending. */
export const isHtmlTarget = (target: CodegenTarget) => target === "web" || target === "electron"

/** Commands to run the generated tests, per target (shown under the files). */
export function runSteps(target: CodegenTarget): string {
  const steps: Record<CodegenTarget, string[]> = {
    web: [
      "pip install -r requirements.txt",
      "playwright install chromium",
      "BASE_URL=https://your-app.example pytest",
    ],
    electron: ["pip install -r requirements.txt", 'APP_PATH="path/to/YourApp.exe" pytest'],
    windows: [
      "pip install -r requirements.txt",
      "set APP_PATH=C:\\Program Files\\YourApp\\YourApp.exe",
      "pytest",
    ],
    android: [
      "pip install -r requirements.txt",
      "appium driver install uiautomator2",
      "appium",
      "APP_PACKAGE=com.example.app APP_ACTIVITY=.MainActivity pytest",
    ],
    ios: [
      "pip install -r requirements.txt",
      "appium driver install xcuitest",
      "appium",
      "BUNDLE_ID=com.example.app pytest",
    ],
  }
  return steps[target].join("\n")
}
