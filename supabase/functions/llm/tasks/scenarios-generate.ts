import { DEPTH_CASES } from "../../_shared/tasks.ts"
import { designText, designValues } from "../../_shared/test-design.ts"
import { commonRules, inputBlock, projectContextBlock } from "../prompt.ts"
import type { TaskDefinition } from "./types.ts"

const TECHNIQUE_NAMES = {
  equivalence_partitioning: "equivalence partitioning",
  boundary_value_analysis: "boundary value analysis",
  decision_table: "decision table testing",
  state_transition: "state transition testing",
  error_guessing: "error guessing",
} as const

const keyNumber = (key: string) => Number(key.slice(key.indexOf("-") + 1))

/**
 * scenarios.generate (SPEC 5.2): test cases for saved requirements or a pasted
 * story, with the chosen ISTQB techniques. Boundary and partition values come
 * from code (field rules), not from the model.
 */
export const scenariosGenerate: TaskDefinition<"scenarios.generate"> = {
  name: "scenarios.generate",
  selectedRequirementIds: (input) => input.requirementIds,
  build: ({ input, project, outputLanguage, images, selected }) => {
    const { min, max } = DEPTH_CASES[input.depth]
    const requirements = [...selected].sort((a, b) => keyNumber(a.key) - keyNumber(b.key))
    const designs = input.fieldRules.map(designValues)
    return {
      system: [
        "You are a senior QA engineer who designs test cases with ISTQB test design techniques.",
        `Write between ${min} and ${max} test cases (depth: ${input.depth}). ${
          input.depth === "smoke"
            ? "Cover only the most important happy paths and the most likely failure."
            : input.depth === "standard"
            ? "Cover the main flows, the important negative cases and the boundaries."
            : "Cover flows, negative cases, boundaries, permissions and unusual states thoroughly."
        }`,
        `Use only these techniques: ${
          input.techniques.map((t) => `${t} (${TECHNIQUE_NAMES[t]})`).join(", ")
        }. Set "technique" to the one each case applies.`,
        "Rules for the fields:",
        "- title: at most 200 characters, says what is verified (for example 'Reject a quantity above the maximum').",
        "- preconditions: the state needed before step 1, or an empty string.",
        "- steps: 1 to 20 steps; action is what the tester does, data is the exact input value or an empty string, expected is the observable result of that step.",
        "- type: positive for valid behaviour, negative for invalid input or forbidden actions, boundary for cases on or next to a boundary.",
        "- priority: how important the case is for release confidence.",
        "- tags: up to 8 short lowercase words (feature, area), may be empty.",
        requirements.length > 0
          ? '- requirementKeys: the keys from <input name="requirements"> this case covers (at least one); never other keys.'
          : "- requirementKeys: always an empty list (the input is a pasted story, not saved requirements).",
        "- rationale: one sentence on how the technique was applied to this case.",
        designs.length > 0 &&
        'Boundary values and equivalence partitions were computed in code and are given in <input name="field_values">. Use exactly these values in step data for boundary_value_analysis and equivalence_partitioning cases; do not invent other boundaries.',
        "Do not repeat the same check in two cases.",
        images.length > 0 &&
        "Screenshots of the application are attached; use the screens, fields and labels they show.",
        commonRules(outputLanguage),
      ]
        .filter(Boolean)
        .join("\n"),
      parts: [
        { text: `Project context:\n${projectContextBlock(project!)}` },
        {
          text: [
            requirements.length > 0 &&
            inputBlock(
              "requirements",
              requirements.map((r) => `${r.key}: ${r.title}\n${r.body}`.trim()).join("\n\n"),
            ),
            input.story && inputBlock("story", input.story),
            designs.length > 0 && inputBlock("field_values", designText(designs)),
          ]
            .filter(Boolean)
            .join("\n\n"),
        },
      ],
      imagePaths: images,
    }
  },
  check: ({ input, selected }, output) => {
    const { min, max } = DEPTH_CASES[input.depth]
    if (output.cases.length < min) {
      return { ok: false, error: `expected at least ${min} cases, got ${output.cases.length}` }
    }
    const keys = new Set(selected.map((r) => r.key))
    for (const c of output.cases) {
      if (c.requirementKeys.some((k) => !keys.has(k))) {
        return { ok: false, error: "a case links a requirement that is not in the input" }
      }
      if (keys.size > 0 && c.requirementKeys.length === 0) {
        return { ok: false, error: "a case links no requirement" }
      }
      if (!input.techniques.includes(c.technique as (typeof input.techniques)[number])) {
        return { ok: false, error: `technique ${c.technique} was not requested` }
      }
    }
    const cases = output.cases.slice(0, max).map((c) => ({
      ...c,
      requirementKeys: [...new Set(c.requirementKeys)],
      tags: [...new Set(c.tags.map((t) => t.toLowerCase()))],
    }))
    return { ok: true, output: { cases } }
  },
}
