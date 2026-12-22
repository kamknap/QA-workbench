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

const DROP_ELEMENTS = "script, style, noscript, template, link, meta, iframe, object, embed"
const KEEP_DATA = /^data-(testid|test|qa|cy|test-id)$/

/**
 * Shrinks a pasted HTML/DOM snippet to what locators need: drops scripts, styles,
 * comments, SVG drawing details, inline styles, event handlers, inline images
 * and data attributes other than test ids. Returns the cleaned HTML.
 */
export function cleanHtml(html: string): string {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html")
  const body = doc.body
  body.querySelectorAll(DROP_ELEMENTS).forEach((el) => el.remove())
  body.querySelectorAll("svg").forEach((svg) => svg.replaceChildren())
  const walker = doc.createTreeWalker(body, NodeFilter.SHOW_COMMENT)
  const comments: Node[] = []
  while (walker.nextNode()) comments.push(walker.currentNode)
  comments.forEach((c) => c.parentNode?.removeChild(c))
  body.querySelectorAll("*").forEach((el) => {
    for (const { name, value } of [...el.attributes]) {
      const drop =
        name === "style" ||
        name.startsWith("on") ||
        name === "srcset" ||
        (name.startsWith("data-") && !KEEP_DATA.test(name)) ||
        ((name === "src" || name === "href") && value.startsWith("data:")) ||
        (value.length > 200 && !name.startsWith("aria-") && name !== "id" && name !== "name")
      if (drop) el.removeAttribute(name)
    }
  })
  return body.innerHTML.replace(/\n\s*\n+/g, "\n").trim()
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
