import { SUGGESTIONS_PER_CALL } from "../../_shared/tasks.ts"
import { commonRules, inputBlock, projectContextBlock } from "../prompt.ts"
import type { TaskDefinition } from "./types.ts"

const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max)}…` : s)
const list = (items: string[]) => items.map((t) => `- ${clip(t, 200)}`).join("\n")

/**
 * requirements.suggest (SPEC 5.0a): user stories the project probably needs,
 * from its context; or one rewrite of a suggestion following the user's details.
 */
export const requirementsSuggest: TaskDefinition<"requirements.suggest"> = {
  name: "requirements.suggest",
  usesRequirements: true,
  build: ({ input, project, outputLanguage, images, requirements }) => {
    const rewrite = input.rewrite
    const task = rewrite
      ? [
        'Rewrite the requirement given in <input name="rewrite_title"> and <input name="rewrite_body">.',
        'Apply the user\'s details from <input name="details"> where they are given; otherwise make it clearer, more specific and more testable.',
        "Return exactly one suggestion.",
      ]
      : [
        `Propose ${SUGGESTIONS_PER_CALL} requirements the project most likely needs and does not have yet.`,
        'Each must be distinct from the existing requirements (<input name="existing_requirements">) and from the excluded titles (<input name="excluded_titles">), also in meaning, not only in wording.',
        "Prefer core user flows of the described roles first, then edge cases, permissions, errors and non-functional needs.",
      ]
    return {
      system: [
        "You are a senior business analyst and QA engineer who writes clear, testable user stories.",
        ...task,
        "Rules for the fields:",
        "- title: at most 120 characters, names the capability (for example 'Apply a discount code at checkout'). No key, no 'As a' sentence.",
        "- body: plain text. First line: 'As a <role>, I want <goal>, so that <benefit>.' using the project's roles when they fit. Then a blank line and acceptance criteria as lines starting with '- ', each one observable and testable (3 to 7 criteria).",
        "- Base every suggestion on the project context; when the context does not say how something works, keep the criteria at the level the context supports instead of inventing specific values.",
        images.length > 0 &&
        "Screenshots of the application are attached; use the screens and fields they show.",
        commonRules(outputLanguage),
      ]
        .filter(Boolean)
        .join("\n"),
      parts: [
        { text: `Project context:\n${projectContextBlock(project!)}` },
        {
          text: [
            requirements.length > 0 && inputBlock("existing_requirements", list(requirements)),
            input.exclude.length > 0 && inputBlock("excluded_titles", list(input.exclude)),
            input.hint && inputBlock("hint", input.hint),
            rewrite && inputBlock("rewrite_title", rewrite.title),
            rewrite && inputBlock("rewrite_body", rewrite.body),
            rewrite?.details && inputBlock("details", rewrite.details),
          ]
            .filter(Boolean)
            .join("\n\n") || "No existing requirements.",
        },
      ],
      imagePaths: images,
    }
  },
}
