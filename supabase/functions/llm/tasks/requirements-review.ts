import { findQuote } from "../../_shared/quotes.ts"
import { commonRules, inputBlock, projectContextBlock } from "../prompt.ts"
import type { TaskDefinition } from "./types.ts"

/**
 * requirements.review (SPEC 5.5): issues with quotes from the text, suggested
 * acceptance criteria and a testability score. Every non-empty quote must be
 * found in the input text, so the model cannot cite words that are not there.
 */
export const requirementsReview: TaskDefinition<"requirements.review"> = {
  name: "requirements.review",
  build: ({ input, project, outputLanguage, images }) => ({
    system: [
      "You are a senior QA engineer and business analyst reviewing a requirement before testing starts.",
      'Review the requirement in <input name="requirement"> against the project context.',
      "Report each real problem once, most important first, with one of these types:",
      "- ambiguity: words that can be read in more than one way or vague terms (fast, user-friendly, etc.).",
      "- missing_acceptance_criteria: no observable conditions that decide when the requirement is met.",
      "- contradiction: two statements that cannot both be true, also against the project context.",
      "- untestable: a statement that no test can pass or fail.",
      "- missing_non_functional: missing performance, security, accessibility or similar needs that matter here.",
      "- unhandled_edge_case: an input, state or error the requirement does not say how to handle.",
      "Rules for the fields:",
      "- quote: the exact words from the requirement the issue is about, copied character for character (at most one sentence). Use an empty string only when the issue is about something that is missing from the text.",
      "- explanation: why it is a problem for testing, in one or two sentences.",
      "- questionForClient: one clear question to the client that would resolve the issue. Always write it in English, whatever the language of the other fields.",
      "- suggestedAcceptanceCriteria: 3 to 8 testable criteria as given / when / then parts (without the words Given, When, Then), covering the main flow and the issues found.",
      "- testabilityScore: 1 (cannot be tested as written) to 5 (every statement is clear and checkable); testabilityJustification explains the score in one or two sentences.",
      "If the requirement is good, return few or no issues and a high score; do not invent problems.",
      images.length > 0 &&
      "Screenshots of the application are attached; use them to spot states and fields the requirement does not cover.",
      commonRules(outputLanguage),
      "Exception: questionForClient is always in English.",
    ]
      .filter(Boolean)
      .join("\n"),
    parts: [
      { text: `Project context:\n${projectContextBlock(project!)}` },
      { text: inputBlock("requirement", input.text) },
    ],
    imagePaths: images,
  }),
  check: ({ input }, output) => {
    const missing = output.issues.find((i) => i.quote !== "" && !findQuote(input.text, i.quote))
    return missing
      ? { ok: false, error: `quote not found in the requirement: ${missing.quote}` }
      : { ok: true, output }
  },
}
