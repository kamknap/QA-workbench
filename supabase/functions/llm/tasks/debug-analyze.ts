import { findQuote } from "../../_shared/quotes.ts"
import { commonRules, inputBlock, projectContextBlock } from "../prompt.ts"
import type { TaskDefinition } from "./types.ts"

const FRAMEWORKS = {
  web: "Playwright (Python, pytest-playwright)",
  desktop: "pywinauto (UIA) or Playwright over CDP for Electron",
  mobile: "Appium (Python client, UiAutomator2 or XCUITest)",
} as const

/**
 * debug.analyze (SPEC 5.7): one diagnosis of a failing UI test with a fix, a way
 * to verify it and how to prevent it. Every evidence quote must be found in the
 * pasted code, error or logs, so the diagnosis rests on what was given.
 */
export const debugAnalyze: TaskDefinition<"debug.analyze"> = {
  name: "debug.analyze",
  build: ({ input, project, outputLanguage, images }) => ({
    system: [
      `You are a senior test automation engineer debugging a failing UI test on the ${input.platform} platform, most likely written with ${
        FRAMEWORKS[input.platform]
      }.`,
      "Find the single most likely root cause and choose one category:",
      "- timing_flaky: races, missing or too short waits, animations, network timing; passes on a retry.",
      "- locator: the element is not found or the wrong one is matched (changed id, text, ambiguity, frame or shadow DOM, a window or screen not yet active).",
      "- test_data: missing, stale or shared data, wrong account or state.",
      "- environment: browser, driver, device or app version, configuration, network, permissions, CI resources.",
      "- product_bug: the application behaves against the expected result; the test is right.",
      "- test_logic: the test itself is wrong (wrong assertion, order, expected value, missing step).",
      "Rules for the fields:",
      "- confidence: 0 to 1; lower it when the input is thin or several causes fit.",
      "- explanation: what happened and why, in two to five sentences.",
      "- evidence: 1 to 6 exact lines or phrases copied character for character from the code, error or logs that support the diagnosis.",
      '- fixKind and fix: "code" with the corrected Python (only the lines that change, with enough context to place them; code and comments in English), or "steps" with numbered steps when the fix is outside the test code (for product_bug: what to report).',
      "- howToVerify: how to confirm the fix (for example run it N times, in CI, on another device).",
      "- prevention: how to avoid this class of failure in future tests.",
      images.length > 0 && "A screenshot taken at the failure is attached; use it.",
      commonRules(outputLanguage),
      "Exception: code in fix and the evidence quotes stay exactly as written in the input or in English.",
    ]
      .filter(Boolean)
      .join("\n"),
    parts: [
      { text: `Project context:\n${projectContextBlock(project!)}` },
      {
        text: [
          input.code && inputBlock("test_code", input.code),
          inputBlock("error", input.error),
          input.logs && inputBlock("logs", input.logs),
        ]
          .filter(Boolean)
          .join("\n\n"),
      },
    ],
    imagePaths: images,
  }),
  check: ({ input }, output) => {
    const sources = [input.code, input.error, input.logs]
    const missing = output.evidence.find((q) => !sources.some((s) => s && findQuote(s, q)))
    return missing
      ? { ok: false, error: `evidence not found in the input: ${missing.slice(0, 120)}` }
      : { ok: true, output }
  },
}
