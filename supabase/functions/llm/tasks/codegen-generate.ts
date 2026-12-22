import {
  CODE_PATH_RE,
  isTestFile,
  LOCATOR_PLACEHOLDER,
  pathProblems,
  unknownTestIds,
} from "../../_shared/codegen.ts"
import { commonRules, inputBlock, projectContextBlock } from "../prompt.ts"
import type { SelectedTestCase, TaskDefinition } from "./types.ts"

const LANGUAGE_NAMES = { en: "English", pl: "Polish" } as const

const keyNumber = (key: string) => Number(key.slice(key.indexOf("-") + 1))

export function testCasesText(cases: SelectedTestCase[]): string {
  return [...cases]
    .sort((a, b) => keyNumber(a.key) - keyNumber(b.key))
    .map((c) =>
      [
        `${c.key}: ${c.title}`,
        c.preconditions && `Preconditions: ${c.preconditions}`,
        ...c.steps.map((s, i) =>
          `${i + 1}. ${s.action}${s.data ? ` [data: ${s.data}]` : ""}${
            s.expected ? ` -> expected: ${s.expected}` : ""
          }`
        ),
      ].filter(Boolean).join("\n")
    )
    .join("\n\n")
}

/**
 * codegen.generate (SPEC 5.6), web: Playwright Python (pytest-playwright) with
 * page objects. Locators come only from the pasted HTML; without it every locator
 * is a marked placeholder. requirements.txt is written by the client, not here.
 */
export const codegenGenerate: TaskDefinition<"codegen.generate"> = {
  name: "codegen.generate",
  selectedTestCaseIds: (input) => input.testCaseIds,
  build: ({ input, project, outputLanguage, testCases }) => {
    const hasStructure = input.structure !== ""
    return {
      system: [
        "You are a senior test automation engineer. Write UI tests in Python with pytest and pytest-playwright (sync API), using the Page Object Model.",
        "Files to return (paths are relative, lowercase snake_case, .py only):",
        "- pages/<screen>_page.py: one class per screen or component; the constructor takes `page: Page` and defines the locators; methods perform user actions and return data or other page objects. No assertions in page objects.",
        '- tests/test_<feature>.py: one test function per test case, named test_<what_it_checks>, with the test case key and title in its docstring (for example """TC-003: Reject an expired code"""). Assertions use Playwright\'s web-first `expect(...)`, never time.sleep or fixed waits.',
        "- conftest.py: override the `browser_context_args` fixture so that base_url comes from the BASE_URL environment variable" +
        (input.baseUrl
          ? `, defaulting to ${JSON.stringify(input.baseUrl)}.`
          : `, defaulting to "http://localhost:3000" with a comment that it must be changed.`),
        "- pages/__init__.py may be empty. Do not return requirements.txt, README or any non-.py file.",
        "Locators, in this order of preference: get_by_role with an accessible name, get_by_label, get_by_test_id, get_by_text; CSS or XPath only when nothing else identifies the element, and then add a locatorWarnings entry for it.",
        hasStructure
          ? 'Take locators only from the HTML in <input name="html">. If an element a step needs is not in it, use the placeholder string ' +
            LOCATOR_PLACEHOLDER +
            ' in place of the locator (for example page.get_by_test_id("' +
            LOCATOR_PLACEHOLDER +
            '")) and add a locatorWarnings entry naming the element.'
          : `No HTML was given, so you do not know the real locators. Write every locator as a placeholder that contains ${LOCATOR_PLACEHOLDER} (for example page.get_by_role("button", name="${LOCATOR_PLACEHOLDER}: Apply")) and add one locatorWarnings entry saying that all locators are placeholders. Never invent ids, test ids or class names.`,
        "Test data comes from the test case steps; put shared values in module-level constants.",
        "Code, identifiers, docstrings and comments are always in English.",
        `assumptions: what the code takes for granted (starting page, logged-in state, existing data), in ${
          LANGUAGE_NAMES[outputLanguage]
        }. locatorWarnings: fragile or placeholder locators and missing ids, in ${
          LANGUAGE_NAMES[outputLanguage]
        }.`,
        commonRules(outputLanguage),
        "Exception: the file contents (code and comments) stay in English.",
      ].join("\n"),
      parts: [
        { text: `Project context:\n${projectContextBlock(project!)}` },
        {
          text: [
            testCases.length > 0 && inputBlock("test_cases", testCasesText(testCases)),
            input.scenario && inputBlock("scenario", input.scenario),
            hasStructure && inputBlock("html", input.structure),
          ]
            .filter(Boolean)
            .join("\n\n"),
        },
      ],
      imagePaths: [],
    }
  },
  check: ({ input, testCases, outputLanguage }, output) => {
    // Drop non-code files the prompt asked the model not to send.
    const files = output.files.filter(
      (f) => CODE_PATH_RE.test(f.path) || !/\.(txt|md|ini|cfg|toml)$/.test(f.path),
    )
    const problems = pathProblems(files)
    if (problems.length > 0) return { ok: false, error: problems.join("; ") }
    const tests = files.filter((f) => isTestFile(f.path)).map((f) => f.content).join("\n")
    const missing = testCases.map((c) => c.key).filter((k) => !tests.includes(k))
    if (missing.length > 0) {
      return { ok: false, error: `no test names test case ${missing.join(", ")}` }
    }
    const code = files.map((f) => f.content).join("\n")
    const warnings = [...output.locatorWarnings]
    if (input.structure === "") {
      if (!code.includes(LOCATOR_PLACEHOLDER)) {
        return { ok: false, error: `no HTML was given but the code has no ${LOCATOR_PLACEHOLDER}` }
      }
      if (warnings.length === 0) {
        return { ok: false, error: "placeholder locators without a locator warning" }
      }
    } else {
      for (const id of unknownTestIds(files, input.structure)) {
        if (id.includes(LOCATOR_PLACEHOLDER)) continue
        warnings.push(
          outputLanguage === "pl"
            ? `data-testid "${id}" nie występuje we wklejonym HTML.`
            : `data-testid "${id}" is not in the HTML you pasted.`,
        )
      }
    }
    return { ok: true, output: { ...output, files, locatorWarnings: warnings.slice(0, 20) } }
  },
}
