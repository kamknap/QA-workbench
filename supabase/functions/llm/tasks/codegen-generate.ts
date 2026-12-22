import {
  CODE_PATH_RE,
  type CodegenTarget,
  type Framework,
  isTestFile,
  LOCATOR_PLACEHOLDER,
  pathProblems,
  TARGET_INFO,
  unknownIds,
  usedIds,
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

interface TargetPrompt {
  /** Who writes what, with which library. */
  intro: string
  /** Page object files and their shape. */
  pages: string
  /** How tests wait and assert. */
  asserts: string
  /** conftest.py: how the app is opened. */
  conftest: (app: string) => string
  /** Locator preference and the placeholder form. */
  locators: string
  placeholderExample: string
  /** What the structure input is called in the prompt. */
  structureName: string
}

const p = LOCATOR_PLACEHOLDER
const orDefault = (value: string, fallback: string) =>
  value
    ? `defaulting to ${JSON.stringify(value)}`
    : `defaulting to ${JSON.stringify(fallback)} with a comment that it must be changed`

const PLAYWRIGHT_PAGES =
  "- pages/<screen>_page.py: one class per screen or component; the constructor takes `page: Page` and defines the locators; methods perform user actions and return data or other page objects. No assertions in page objects."
const PLAYWRIGHT_ASSERTS =
  "Assertions use Playwright's web-first `expect(...)`, never time.sleep or fixed waits."
const PLAYWRIGHT_LOCATORS =
  "Locators, in this order of preference: get_by_role with an accessible name, get_by_label, get_by_test_id, get_by_text; CSS or XPath only when nothing else identifies the element, and then add a locatorWarnings entry for it."

const APPIUM_COMMON = {
  pages:
    "- pages/<screen>_screen.py: one class per screen; the constructor takes the driver and keeps locators as (AppiumBy.<STRATEGY>, value) tuples; methods wait for the element, act, and return data or other screen objects. No assertions in screen objects.",
  asserts:
    "Wait with selenium's WebDriverWait and expected_conditions, never time.sleep. Assert with plain `assert` on element state (is_displayed(), text, get_attribute).",
}

const TARGET_PROMPTS: Record<CodegenTarget, TargetPrompt> = {
  web: {
    intro:
      "Write UI tests for a web app in Python with pytest and pytest-playwright (sync API), using the Page Object Model.",
    pages: PLAYWRIGHT_PAGES,
    asserts: PLAYWRIGHT_ASSERTS,
    conftest: (app) =>
      `- conftest.py: override the \`browser_context_args\` fixture so that base_url comes from the BASE_URL environment variable, ${
        orDefault(app, "http://localhost:3000")
      }.`,
    locators: PLAYWRIGHT_LOCATORS,
    placeholderExample: `page.get_by_role("button", name="${p}: Apply")`,
    structureName: "HTML",
  },
  electron: {
    intro:
      "Write UI tests for an Electron desktop app in Python with pytest and pytest-playwright (sync API), using the Page Object Model. Playwright for Python has no Electron API: the app is driven over the Chrome DevTools Protocol.",
    pages: PLAYWRIGHT_PAGES,
    asserts: PLAYWRIGHT_ASSERTS,
    conftest: (app) =>
      `- conftest.py: a function-scoped \`app_page\` fixture that starts the app with subprocess.Popen([APP_PATH, "--remote-debugging-port=9222"]), where APP_PATH comes from the APP_PATH environment variable, ${
        orDefault(app, "path/to/YourApp.exe")
      }; waits until http://127.0.0.1:9222/json/version answers (urllib, with a timeout); connects with pytest-playwright's \`playwright\` fixture: playwright.chromium.connect_over_cdp("http://127.0.0.1:9222"); yields the first page of the first context (waiting for it if there is none yet); and in teardown closes the connection and terminates the process. Tests take \`app_page: Page\`.`,
    locators: PLAYWRIGHT_LOCATORS,
    placeholderExample: `page.get_by_role("button", name="${p}: Save")`,
    structureName: "HTML",
  },
  windows: {
    intro:
      'Write UI tests for a Windows desktop app in Python with pytest and pywinauto (backend="uia"), using the Page Object Model.',
    pages:
      "- pages/<window>_window.py: one class per window or dialog; the constructor takes the pywinauto window specification and defines child_window(...) specifications as attributes; methods act (click_input(), type_keys(), set_edit_text(), select()) and return data or other window objects. No assertions in window objects.",
    asserts:
      'Wait with wait("visible"), wait("enabled") or exists(timeout=...), never time.sleep. Assert with plain `assert` on window_text(), is_enabled(), is_checked() or texts().',
    conftest: (app) =>
      `- conftest.py: an \`app\` fixture that starts Application(backend="uia").start(APP_PATH), where APP_PATH comes from the APP_PATH environment variable, ${
        orDefault(app, "C:\\Program Files\\YourApp\\YourApp.exe")
      }, yields it and kills it in teardown; and a \`main_window\` fixture that returns the main window specification after wait("visible").`,
    locators:
      "Locators, in this order of preference: child_window(auto_id=..., control_type=...), child_window(title=..., control_type=...), child_window(title_re=...); never screen coordinates or found_index without a locatorWarnings entry.",
    placeholderExample: `window.child_window(auto_id="${p}: Save", control_type="Button")`,
    structureName: "control identifiers dump",
  },
  android: {
    intro:
      "Write UI tests for an Android app in Python with pytest and the Appium Python client (UiAutomator2 driver), using the Page Object Model.",
    ...APPIUM_COMMON,
    conftest: (app) =>
      `- conftest.py: a \`driver\` fixture that builds UiAutomator2Options (from appium.options.android import UiAutomator2Options) with app_package and app_activity read from the APP_PACKAGE and APP_ACTIVITY environment variables (${
        app
          ? `defaults taken from ${JSON.stringify(app)}, given as package or package/activity`
          : "placeholder defaults with a comment that they must be changed"
      }), creates webdriver.Remote(APPIUM_URL, options=options) (from appium import webdriver) where APPIUM_URL comes from the environment, default "http://127.0.0.1:4723", yields it and calls quit() in teardown.`,
    locators:
      "Locators, in this order of preference: AppiumBy.ACCESSIBILITY_ID (content-desc), AppiumBy.ID (resource-id), AppiumBy.ANDROID_PREDICATE or AppiumBy.ANDROID_CLASS_CHAIN; XPath only when nothing else identifies the element, and then add a locatorWarnings entry for it.",
    placeholderExample: `(AppiumBy.ACCESSIBILITY_ID, "${p}: Log in")`,
    structureName: "page source XML",
  },
  ios: {
    intro:
      "Write UI tests for an iOS app in Python with pytest and the Appium Python client (XCUITest driver), using the Page Object Model.",
    ...APPIUM_COMMON,
    conftest: (app) =>
      `- conftest.py: a \`driver\` fixture that builds XCUITestOptions (from appium.options.ios import XCUITestOptions) with bundle_id from the BUNDLE_ID environment variable, ${
        orDefault(app, "com.example.app")
      }, and udid or device_name from the environment when set; creates webdriver.Remote(APPIUM_URL, options=options) (from appium import webdriver) where APPIUM_URL comes from the environment, default "http://127.0.0.1:4723", yields it and calls quit() in teardown.`,
    locators:
      "Locators, in this order of preference: AppiumBy.ACCESSIBILITY_ID (accessibility identifier or name), AppiumBy.IOS_PREDICATE, AppiumBy.IOS_CLASS_CHAIN; XPath only when nothing else identifies the element, and then add a locatorWarnings entry for it.",
    placeholderExample: `(AppiumBy.ACCESSIBILITY_ID, "${p}: Log in")`,
    structureName: "page source XML",
  },
}

/** What the id check calls a missing id, per framework and language. */
const ID_NAMES: Record<Framework, string> = {
  playwright: "data-testid",
  pywinauto: "AutomationId",
  appium: "accessibility id / resource-id",
}

/**
 * codegen.generate (SPEC 5.6): pytest code with page objects for the target's
 * framework (Playwright, pywinauto, Appium). Locators come only from the pasted
 * structure; without it every locator is a marked placeholder. requirements.txt
 * is written by the client, not here.
 */
export const codegenGenerate: TaskDefinition<"codegen.generate"> = {
  name: "codegen.generate",
  selectedTestCaseIds: (input) => input.testCaseIds,
  build: ({ input, project, outputLanguage, testCases }) => {
    const hasStructure = input.structure !== ""
    const tp = TARGET_PROMPTS[input.target]
    const app = input.target === "web" ? input.baseUrl : input.app
    return {
      system: [
        `You are a senior test automation engineer. ${tp.intro}`,
        "Files to return (paths are relative, lowercase snake_case, .py only):",
        tp.pages,
        `- tests/test_<feature>.py: one test function per test case, named test_<what_it_checks>, with the test case key and title in its docstring (for example """TC-003: Reject an expired code"""). ${tp.asserts}`,
        tp.conftest(app),
        "- pages/__init__.py with a one-line comment. Return at most 8 files. Do not return requirements.txt, README or any non-.py file.",
        tp.locators,
        hasStructure
          ? `Take locators only from the ${tp.structureName} in <input name="structure">. If an element a step needs is not in it, put the placeholder string ${p} in place of the locator value (for example ${tp.placeholderExample}) and add a locatorWarnings entry naming the element.`
          : `No ${tp.structureName} was given, so you do not know the real locators. Write every locator as a placeholder that contains ${p} (for example ${tp.placeholderExample}) and add one locatorWarnings entry saying that all locators are placeholders. Never invent ids, test ids or class names.`,
        "Test data comes from the test case steps; put shared values in module-level constants.",
        "Code, identifiers, docstrings and comments are always in English.",
        `assumptions: what the code takes for granted (starting screen, logged-in state, existing data, installed tools), in ${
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
            inputBlock("target", input.target),
            testCases.length > 0 && inputBlock("test_cases", testCasesText(testCases)),
            input.scenario && inputBlock("scenario", input.scenario),
            hasStructure && inputBlock("structure", input.structure),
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
    // Each selected case must map to a test: its key in any test file, in the
    // docstring ("TC-003") or the function name ("tc_003").
    const tests = files.filter((f) => isTestFile(f.path)).map((f) => f.content).join("\n")
      .toLowerCase()
    const missing = testCases.map((c) => c.key).filter((k) =>
      !tests.includes(k.toLowerCase()) && !tests.includes(k.toLowerCase().replace("-", "_"))
    )
    if (missing.length > 0) {
      return { ok: false, error: `no test names test case ${missing.join(", ")}` }
    }
    const code = files.map((f) => f.content).join("\n")
    const warnings = [...output.locatorWarnings]
    const framework = TARGET_INFO[input.target].framework
    const pl = outputLanguage === "pl"
    if (input.structure === "") {
      // Without a structure the model cannot know ids: an id-based locator that is
      // not a placeholder is invented. Role, label and text locators taken from the
      // test case wording are allowed.
      const invented = usedIds(code, framework).filter((id) => !id.includes(LOCATOR_PLACEHOLDER))
      if (invented.length > 0) {
        return {
          ok: false,
          error: `no structure was given but the code uses ids ${invented.slice(0, 3).join(", ")}`,
        }
      }
      if (warnings.length === 0) {
        warnings.push(
          pl
            ? "Nie wklejono struktury ekranu, więc lokatory są zgadnięte z opisu kroków. Sprawdź je albo wklej strukturę."
            : "No screen structure was pasted, so the locators are guesses from the step wording. Check them or paste the structure.",
        )
      }
    } else {
      for (const id of unknownIds(files, input.structure, framework)) {
        if (id.includes(LOCATOR_PLACEHOLDER)) continue
        warnings.push(
          pl
            ? `${ID_NAMES[framework]} "${id}" nie występuje we wklejonej strukturze.`
            : `${ID_NAMES[framework]} "${id}" is not in the structure you pasted.`,
        )
      }
    }
    return { ok: true, output: { ...output, files, locatorWarnings: warnings.slice(0, 20) } }
  },
}
