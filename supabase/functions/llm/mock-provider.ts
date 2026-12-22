import type { GenerateRequest, GenerateResult, LLMProvider } from "./provider.ts"
import { ProviderError } from "./provider.ts"
import ping from "./fixtures/system.ping.json" with { type: "json" }
import polish from "./fixtures/bug_report.polish.json" with { type: "json" }
import suggest from "./fixtures/requirements.suggest.json" with { type: "json" }
import scenarios from "./fixtures/scenarios.generate.json" with { type: "json" }
import review from "./fixtures/requirements.review.json" with { type: "json" }
import codegen from "./fixtures/codegen.generate.json" with { type: "json" }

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
 * codegen.generate writes a page object, one test per input test case key and a
 * conftest.py; it uses the first data-testid values of the pasted HTML as
 * locators, or TODO_LOCATOR placeholders without HTML.
 */
const fixtures: Record<string, { en: unknown; pl: unknown }> = {
  "system.ping": { en: ping, pl: ping },
  "bug_report.polish": polish,
  "requirements.suggest": suggest,
  "scenarios.generate": scenarios,
  "requirements.review": review,
  "codegen.generate": { en: codegen.en, pl: codegen.pl },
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

function mockCodegen(prompt: string, lang: "en" | "pl") {
  const f = codegen[lang]
  const cases = [...inputOf(prompt, "test_cases").matchAll(/^(TC-\d+): (.+)$/gm)].map((m) => ({
    key: m[1]!,
    title: m[2]!,
  }))
  const html = inputOf(prompt, "html")
  const ids = [...html.matchAll(/data-testid="([^"]+)"/g)].map((m) => m[1]!)
  const loc = (i: number, label: string) =>
    ids[i]
      ? `page.get_by_test_id("${ids[i]}")`
      : `page.get_by_role("button", name="TODO_LOCATOR: ${label}")`
  const tests = (cases.length ? cases : [{ key: "", title: "Scenario" }]).map((c, i) =>
    [
      `def test_case_${i + 1}(page: Page) -> None:`,
      `    """${c.key ? `${c.key}: ` : ""}${c.title}"""`,
      "    app = AppPage(page)",
      '    app.open("/")',
      "    app.submit()",
      "    expect(app.result).to_be_visible()",
    ].join("\n")
  )
  return {
    files: [
      { path: "pages/__init__.py", content: "# Page objects.\n" },
      {
        path: "pages/app_page.py",
        content: [
          "from playwright.sync_api import Page",
          "",
          "",
          "class AppPage:",
          "    def __init__(self, page: Page) -> None:",
          "        self.page = page",
          `        self.submit_button = ${loc(0, "Submit")}`,
          `        self.result = ${loc(1, "Result")}`,
          "",
          "    def open(self, path: str) -> None:",
          "        self.page.goto(path)",
          "",
          "    def submit(self) -> None:",
          "        self.submit_button.click()",
          "",
        ].join("\n"),
      },
      {
        path: "tests/test_generated.py",
        content:
          `from playwright.sync_api import Page, expect\n\nfrom pages.app_page import AppPage\n\n\n${
            tests.join("\n\n\n")
          }\n`,
      },
      {
        path: "conftest.py",
        content: [
          "import os",
          "",
          "import pytest",
          "",
          "",
          '@pytest.fixture(scope="session")',
          "def browser_context_args(browser_context_args):",
          '    return {**browser_context_args, "base_url": os.environ.get("BASE_URL", "http://localhost:3000")}',
          "",
        ].join("\n"),
      },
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
