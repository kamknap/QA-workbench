import type { GenerateRequest, GenerateResult, LLMProvider } from "./provider.ts"
import { ProviderError } from "./provider.ts"
import ping from "./fixtures/system.ping.json" with { type: "json" }
import polish from "./fixtures/bug_report.polish.json" with { type: "json" }
import suggest from "./fixtures/requirements.suggest.json" with { type: "json" }
import scenarios from "./fixtures/scenarios.generate.json" with { type: "json" }
import review from "./fixtures/requirements.review.json" with { type: "json" }
import codegen from "./fixtures/codegen.generate.json" with { type: "json" }
import debug from "./fixtures/debug.analyze.json" with { type: "json" }
import apiGen from "./fixtures/api.generate.json" with { type: "json" }
import testdataFx from "./fixtures/testdata.generate.json" with { type: "json" }
import regressionFx from "./fixtures/regression.select.json" with { type: "json" }
import { simpleRows } from "../_shared/testdata.ts"
import { testDataInputSchema } from "../_shared/tasks.ts"

/**
 * Mock mode (LLM_MOCK=true): deterministic fixtures, no quota used. The rest of
 * the pipeline (auth, limits, validation, usage) runs as in production.
 * Test hooks in the user's text: "#fail" returns output that fails validation,
 * "#ratelimit" answers like a Gemini per-minute 429 that asks to wait 30 s.
 * requirements.suggest returns the first 3 pool items whose titles are not in the
 * prompt yet (existing or excluded), or the rewrite fixture for a rewrite.
 * scenarios.generate returns the smallest count the depth allows, spreads the
 * requested techniques and the input requirement keys over the cases, and puts
 * the computed boundary values of the first field into the first case.
 * requirements.review quotes the first words of the requirement, so the quote
 * check passes; "#badquote" in the text makes it quote words that are not there.
 * debug.analyze picks timing_flaky for a timeout, product_bug for an assertion,
 * locator otherwise, and cites the error's first line ("#badquote": a line that
 * is not in the input).
 * codegen.generate writes a page object, one test per input test case key and a
 * conftest.py; it uses the first data-testid values of the pasted HTML as
 * locators, or TODO_LOCATOR placeholders without HTML.
 * api.generate writes, per input operation, a positive case, a validation case
 * for a request with a body, an auth case when the details name security and a
 * not_found case for a path with {params}; "#badpath" puts a path that is not
 * in the input into the first case.
 * testdata.generate builds the asked number of valid rows with the shared
 * code-only generator from the fields in the prompt's JSON block;
 * "#badrows" makes every email row use a real-looking domain.
 * regression.select picks the listed test cases whose titles share words of
 * four or more letters with the change (two or more: high, one: medium), or
 * the first two as low when none do; "#badkey" adds an unknown key.
 */
const fixtures: Record<string, { en: unknown; pl: unknown }> = {
  "system.ping": { en: ping, pl: ping },
  "bug_report.polish": polish,
  "requirements.suggest": suggest,
  "scenarios.generate": scenarios,
  "requirements.review": review,
  "codegen.generate": { en: codegen.en, pl: codegen.pl },
  "debug.analyze": { en: debug.en, pl: debug.pl },
  "api.generate": apiGen,
  "testdata.generate": testdataFx,
  "regression.select": regressionFx,
}

function mockSuggestions(prompt: string, lang: "en" | "pl") {
  const f = suggest[lang]
  if (prompt.includes('<input name="rewrite_title">')) return { suggestions: [f.rewrite] }
  const fresh = f.pool.filter((s) => !prompt.includes(s.title))
  return { suggestions: (fresh.length > 0 ? fresh : f.pool).slice(0, 3) }
}

function mockScenarios(system: string, prompt: string, lang: "en" | "pl") {
  const pool = scenarios[lang].pool
  const count = Number(/between (\d+) and/.exec(system)?.[1] ?? 3)
  const techniques = [...(/Use only these techniques: (.*)\./.exec(system)?.[1] ?? "other")
    .matchAll(/([a-z_]+) \(/g)].map((m) => m[1])
  const reqBlock = /<input name="requirements">\n([\s\S]*?)\n<\/input>/.exec(prompt)?.[1] ?? ""
  const keys = [...reqBlock.matchAll(/^(REQ-\d+): /gm)].map((m) => m[1])
  const boundaries = /Boundary values: (.*)/.exec(prompt)?.[1]
  return {
    cases: Array.from({ length: count }, (_, i) => {
      const base = structuredClone(pool[i % pool.length])
      const round = Math.floor(i / pool.length)
      return {
        ...base,
        title: round ? `${base.title} (${round + 1})` : base.title,
        steps: i === 0 && boundaries
          ? base.steps.map((s) => ({ ...s, data: boundaries }))
          : base.steps,
        technique: techniques[i % techniques.length] ?? "other",
        requirementKeys: keys.length ? [keys[i % keys.length]] : [],
      }
    }),
  }
}

function mockReview(prompt: string, lang: "en" | "pl") {
  const text = /<input name="requirement">\n([\s\S]*?)\n<\/input>/.exec(prompt)?.[1] ?? ""
  const words = text.trim().split(/\s+/).slice(0, 6).join(" ")
  const quote = text.includes("#badquote") ? "words that are not in the text" : words
  const r = structuredClone(review[lang])
  r.issues = r.issues.map((i) => (i.quote === "{first_words}" ? { ...i, quote } : i))
  return r
}

const inputOf = (prompt: string, name: string) =>
  new RegExp(`<input name="${name}">\\n([\\s\\S]*?)\\n</input>`).exec(prompt)?.[1] ?? ""

/** debug.analyze: category from the error text, the error's first line as evidence. */
function mockDebug(prompt: string, lang: "en" | "pl") {
  const f = debug[lang]
  const error = inputOf(prompt, "error")
  const category = /timeout/i.test(error)
    ? "timing_flaky"
    : /assert/i.test(error)
    ? "product_bug"
    : "locator"
  const firstLine = error.split("\n").find((l) => l.trim())?.trim() ?? error
  const bug = category === "product_bug"
  return {
    category,
    confidence: 0.8,
    explanation: f.explanations[category as keyof typeof f.explanations],
    evidence: [error.includes("#badquote") ? "a line that is not in the input" : firstLine],
    fixKind: bug ? "steps" : "code",
    fix: bug ? f.steps : f.fix,
    howToVerify: f.howToVerify,
    prevention: f.prevention,
  }
}

function mockApi(prompt: string, lang: "en" | "pl") {
  const f = apiGen[lang]
  const blocks = [...prompt.matchAll(/<input name="operation_\d+">\n([\s\S]*?)\n<\/input>/g)]
  const auth = [{ name: "Authorization", value: "Bearer {{token}}" }]
  const testCases = blocks.flatMap(([, block]) => {
    const [method, path] = block!.split("\n")[0]!.split(" ") as [string, string]
    const params = [...path.matchAll(/\{([^}]+)\}/g)].map((m) => ({ name: m[1]!, value: "1" }))
    const secured = /security/i.test(block!)
    const hasBody = ["POST", "PUT", "PATCH"].includes(method)
    const headers = [
      ...(hasBody ? [{ name: "Content-Type", value: "application/json" }] : []),
      ...(secured ? auth : []),
    ]
    const base = { method, path, pathParams: params, query: [], headers }
    const ok = method === "POST" ? 201 : method === "DELETE" ? 204 : 200
    return [
      {
        ...base,
        title: f.positive,
        category: "positive",
        body: hasBody ? '{"name": "Test item"}' : "",
        expectedStatus: ok,
        assertions: ok === 204 ? [] : [{ path: "", check: "type", expected: "object" }],
      },
      ...(hasBody
        ? [{
          ...base,
          title: f.validation,
          category: "validation",
          body: "{}",
          expectedStatus: 400,
          assertions: [],
        }]
        : []),
      ...(secured
        ? [{
          ...base,
          headers: headers.filter((h) => h.name !== "Authorization"),
          title: f.auth,
          category: "auth",
          body: hasBody ? '{"name": "Test item"}' : "",
          expectedStatus: 401,
          assertions: [],
        }]
        : []),
      ...(params.length > 0
        ? [{
          ...base,
          pathParams: params.map((p) => ({ ...p, value: "999999" })),
          title: f.notFound,
          category: "not_found",
          body: hasBody ? '{"name": "Test item"}' : "",
          expectedStatus: 404,
          assertions: [],
        }]
        : []),
    ]
  })
  if (prompt.includes("#badpath") && testCases[0]) testCases[0].path = "/not-in-the-input"
  return { testCases, notes: f.notes }
}

function mockTestData(prompt: string, lang: "en" | "pl") {
  const input = testDataInputSchema.parse(JSON.parse(inputOf(prompt, "fields_json")))
  const rows = simpleRows(input.fields, input.count)
  if (prompt.includes("#badrows")) {
    input.fields.forEach((f, i) => {
      if (f.type === "email") {
        rows.forEach((r) => (r[i] = r[i]!.replace("@example.com", "@gmail.com")))
      }
    })
  }
  return { rows, notes: testdataFx[lang].notes }
}

function mockRegression(prompt: string, lang: "en" | "pl") {
  const f = regressionFx[lang]
  const change = inputOf(prompt, "change")
  const words = new Set(change.toLowerCase().match(/\p{L}{4,}/gu) ?? [])
  const cases = inputOf(prompt, "test_cases").split("\n").flatMap((line) => {
    const [key, title] = line.split(" | ")
    return key && /^TC-\d+$/.test(key) ? [{ key, title: title ?? "" }] : []
  })
  const scored = cases.map((c) => ({
    ...c,
    hits: [...new Set(c.title.toLowerCase().match(/\p{L}{4,}/gu) ?? [])].filter((w) =>
      words.has(w)
    ),
  }))
  const hits = scored.filter((c) => c.hits.length > 0)
  const selected = hits.length > 0
    ? hits.map((c) => ({
      testCaseKey: c.key,
      risk: c.hits.length >= 2 ? "high" : "medium",
      rationale: f.rationale.replace("{words}", c.hits.join(", ")),
    }))
    : cases.slice(0, 2).map((c) => ({ testCaseKey: c.key, risk: "low", rationale: f.smoke }))
  if (change.includes("#badkey")) {
    selected.push({ testCaseKey: "TC-999", risk: "low", rationale: f.smoke })
  }
  return { selected, areas: f.areas, untestedAreas: f.untestedAreas }
}

type MockTarget = "web" | "electron" | "windows" | "android" | "ios"

/** Structure attributes the mock reads ids from, per target. */
const MOCK_ID_RE: Record<MockTarget, RegExp> = {
  web: /data-testid="([^"]+)"/g,
  electron: /data-testid="([^"]+)"/g,
  windows: /auto_id="([^"]+)"/g,
  android: /(?:content-desc|resource-id)="([^"]+)"/g,
  ios: /\bname="([^"]+)"/g,
}

/** Page object, test header and conftest for each framework the mock writes. */
function mockFrameworkFiles(target: MockTarget, loc: (i: number, label: string) => string) {
  if (target === "windows") {
    return {
      page: [
        "class MainWindow:",
        "    def __init__(self, window) -> None:",
        "        self.window = window",
        `        self.submit_button = window.child_window(${
          loc(0, "Submit")
        }, control_type="Button")`,
        `        self.result = window.child_window(${loc(1, "Result")}, control_type="Text")`,
        "",
        "    def submit(self) -> None:",
        "        self.submit_button.click_input()",
        "",
      ],
      testHead: "from pages.main_window import MainWindow",
      fixture: "main_window",
      body: [
        "    app = MainWindow(main_window)",
        "    app.submit()",
        '    assert app.result.wait("visible").window_text()',
      ],
      pagePath: "pages/main_window.py",
      conftest: [
        "import os",
        "",
        "import pytest",
        "from pywinauto import Application",
        "",
        'APP_PATH = os.environ.get("APP_PATH", r"C:\\Program Files\\YourApp\\YourApp.exe")',
        "",
        "",
        "@pytest.fixture",
        "def app():",
        '    application = Application(backend="uia").start(APP_PATH)',
        "    yield application",
        "    application.kill()",
        "",
        "",
        "@pytest.fixture",
        "def main_window(app):",
        "    window = app.top_window()",
        '    window.wait("visible")',
        "    return window",
        "",
      ],
    }
  }
  if (target === "android" || target === "ios") {
    const options = target === "android" ? "UiAutomator2Options" : "XCUITestOptions"
    return {
      page: [
        "from appium.webdriver.common.appiumby import AppiumBy",
        "from selenium.webdriver.support import expected_conditions as EC",
        "from selenium.webdriver.support.ui import WebDriverWait",
        "",
        "",
        "class MainScreen:",
        `    SUBMIT = ${loc(0, "Submit")}`,
        `    RESULT = ${loc(1, "Result")}`,
        "",
        "    def __init__(self, driver) -> None:",
        "        self.driver = driver",
        "        self.wait = WebDriverWait(driver, 10)",
        "",
        "    def submit(self) -> None:",
        "        self.wait.until(EC.element_to_be_clickable(self.SUBMIT)).click()",
        "",
        "    def result_visible(self) -> bool:",
        "        return self.wait.until(EC.visibility_of_element_located(self.RESULT)).is_displayed()",
        "",
      ],
      testHead: "from pages.main_screen import MainScreen",
      fixture: "driver",
      body: [
        "    screen = MainScreen(driver)",
        "    screen.submit()",
        "    assert screen.result_visible()",
      ],
      pagePath: "pages/main_screen.py",
      conftest: [
        "import os",
        "",
        "import pytest",
        "from appium import webdriver",
        `from appium.options.${target === "android" ? "android" : "ios"} import ${options}`,
        "",
        'APPIUM_URL = os.environ.get("APPIUM_URL", "http://127.0.0.1:4723")',
        "",
        "",
        "@pytest.fixture",
        "def driver():",
        `    options = ${options}()`,
        ...(target === "android"
          ? [
            '    options.app_package = os.environ.get("APP_PACKAGE", "com.example.app")',
            '    options.app_activity = os.environ.get("APP_ACTIVITY", ".MainActivity")',
          ]
          : ['    options.bundle_id = os.environ.get("BUNDLE_ID", "com.example.app")']),
        "    session = webdriver.Remote(APPIUM_URL, options=options)",
        "    yield session",
        "    session.quit()",
        "",
      ],
    }
  }
  return {
    page: [
      "from playwright.sync_api import Page",
      "",
      "",
      "class AppPage:",
      "    def __init__(self, page: Page) -> None:",
      "        self.page = page",
      `        self.submit_button = ${loc(0, "Submit")}`,
      `        self.result = ${loc(1, "Result")}`,
      "",
      "    def submit(self) -> None:",
      "        self.submit_button.click()",
      "",
    ],
    testHead: "from playwright.sync_api import Page, expect\n\nfrom pages.app_page import AppPage",
    fixture: target === "electron" ? "app_page: Page" : "page: Page",
    body: [
      `    app = AppPage(${target === "electron" ? "app_page" : "page"})`,
      ...(target === "web" ? ['    page.goto("/")'] : []),
      "    app.submit()",
      "    expect(app.result).to_be_visible()",
    ],
    pagePath: "pages/app_page.py",
    conftest: target === "electron"
      ? [
        "import os",
        "import subprocess",
        "import time",
        "import urllib.request",
        "",
        "import pytest",
        "",
        'APP_PATH = os.environ.get("APP_PATH", "path/to/YourApp.exe")',
        'CDP_URL = "http://127.0.0.1:9222"',
        "",
        "",
        "@pytest.fixture",
        "def app_page(playwright):",
        '    process = subprocess.Popen([APP_PATH, "--remote-debugging-port=9222"])',
        "    for _ in range(50):",
        "        try:",
        '            urllib.request.urlopen(f"{CDP_URL}/json/version", timeout=1)',
        "            break",
        "        except OSError:",
        "            time.sleep(0.2)",
        "    browser = playwright.chromium.connect_over_cdp(CDP_URL)",
        "    context = browser.contexts[0]",
        '    page = context.pages[0] if context.pages else context.wait_for_event("page")',
        "    yield page",
        "    browser.close()",
        "    process.terminate()",
        "",
      ]
      : [
        "import os",
        "",
        "import pytest",
        "",
        "",
        '@pytest.fixture(scope="session")',
        "def browser_context_args(browser_context_args):",
        '    return {**browser_context_args, "base_url": os.environ.get("BASE_URL", "http://localhost:3000")}',
        "",
      ],
  }
}

function mockCodegen(prompt: string, lang: "en" | "pl") {
  const f = codegen[lang]
  const target = (inputOf(prompt, "target") || "web") as MockTarget
  const cases = [...inputOf(prompt, "test_cases").matchAll(/^(TC-\d+): (.+)$/gm)].map((m) => ({
    key: m[1]!,
    title: m[2]!,
  }))
  const structure = inputOf(prompt, "structure")
  const ids = [...structure.matchAll(MOCK_ID_RE[target])].map((m) => m[1]!)
  const loc = (i: number, label: string) => {
    const id = ids[i] ?? `TODO_LOCATOR: ${label}`
    if (target === "windows") return `auto_id="${id}"`
    if (target === "android" || target === "ios") return `(AppiumBy.ACCESSIBILITY_ID, "${id}")`
    return ids[i] ? `page.get_by_test_id("${id}")` : `page.get_by_role("button", name="${id}")`
  }
  const fw = mockFrameworkFiles(target, loc)
  const tests = (cases.length ? cases : [{ key: "", title: "Scenario" }]).map((c, i) =>
    [
      `def test_case_${i + 1}(${fw.fixture}) -> None:`,
      `    """${c.key ? `${c.key}: ` : ""}${c.title}"""`,
      ...fw.body,
    ].join("\n")
  )
  return {
    files: [
      { path: "pages/__init__.py", content: "# Page objects.\n" },
      { path: fw.pagePath, content: fw.page.join("\n") },
      {
        path: "tests/test_generated.py",
        content: `${fw.testHead}\n\n\n${tests.join("\n\n\n")}\n`,
      },
      { path: "conftest.py", content: fw.conftest.join("\n") },
    ],
    assumptions: f.assumptions,
    locatorWarnings: ids.length >= 2 ? [] : [f.placeholderWarning],
  }
}

export class MockProvider implements LLMProvider {
  readonly model = "mock"
  readonly mock = true

  generate(req: GenerateRequest): Promise<GenerateResult> {
    const text = req.parts.map((p) => ("text" in p ? p.text : "")).join("\n")
    if (text.includes("#ratelimit")) {
      return Promise.reject(new ProviderError("mock rate limit", 429, 30, "minute"))
    }
    const fixture = fixtures[req.meta.task]
    if (!fixture) return Promise.reject(new ProviderError(`no fixture for ${req.meta.task}`, 500))
    const json = text.includes("#fail")
      ? { unexpected: "shape" }
      : req.meta.task === "requirements.suggest"
      ? mockSuggestions(text, req.meta.outputLanguage)
      : req.meta.task === "requirements.review"
      ? mockReview(text, req.meta.outputLanguage)
      : req.meta.task === "debug.analyze"
      ? mockDebug(text, req.meta.outputLanguage)
      : req.meta.task === "api.generate"
      ? mockApi(text, req.meta.outputLanguage)
      : req.meta.task === "testdata.generate"
      ? mockTestData(text, req.meta.outputLanguage)
      : req.meta.task === "regression.select"
      ? mockRegression(text, req.meta.outputLanguage)
      : req.meta.task === "codegen.generate"
      ? mockCodegen(text, req.meta.outputLanguage)
      : req.meta.task === "scenarios.generate"
      ? mockScenarios(req.system, text, req.meta.outputLanguage)
      : structuredClone(fixture[req.meta.outputLanguage])
    const images = req.parts.filter((p) => "image" in p).length
    return Promise.resolve({
      json,
      usage: { inputTokens: 100 + text.length + images * 258, outputTokens: 200 },
    })
  }
}
