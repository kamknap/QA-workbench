import { MAX_REGRESSION_CASES, MAX_REGRESSION_SELECTED } from "../../_shared/tasks.ts"
import type { RegressionResult, Risk } from "../../_shared/tasks.ts"
import { commonRules, inputBlock, projectContextBlock } from "../prompt.ts"
import type { BuildContext, LibraryCase, TaskDefinition } from "./types.ts"

const LINKED_RATIONALE = {
  en: "Linked to a requirement the change touches.",
  pl: "Powiązany z wymaganiem, którego dotyczy zmiana.",
} as const

const RISK_ORDER: Record<Risk, number> = { high: 0, medium: 1, low: 2 }

/** Cases linked to a picked requirement, then the newest others, up to the cap. */
export function casesToSend(ctx: BuildContext<"regression.select">): {
  sent: LibraryCase[]
  linked: Set<string>
} {
  const changed = new Set(ctx.selected.map((r) => r.key))
  const linkedCases = ctx.library.filter((c) => c.requirementKeys.some((k) => changed.has(k)))
  const linked = new Set(linkedCases.map((c) => c.key))
  const others = ctx.library.filter((c) => !linked.has(c.key))
  const room = Math.max(0, MAX_REGRESSION_CASES - linkedCases.length)
  return { sent: [...linkedCases, ...others.slice(0, room)], linked }
}

const caseLine = (c: LibraryCase) =>
  [
    c.key,
    c.title,
    `${c.type}, ${c.priority}`,
    c.tags.length > 0 ? `tags: ${c.tags.join(", ")}` : "",
    c.requirementKeys.length > 0 ? `covers: ${c.requirementKeys.join(", ")}` : "",
  ]
    .filter(Boolean)
    .join(" | ")

/**
 * regression.select (SPEC 5.10): ranks the project's saved test cases for a
 * change. The function loads them through RLS; code checks every key, removes
 * repeats and always adds the cases linked to the requirements the user picked.
 */
export const regressionSelect: TaskDefinition<"regression.select"> = {
  name: "regression.select",
  usesTestCaseLibrary: true,
  selectedRequirementIds: (input) => input.requirementIds,
  build: (ctx) => {
    const { input, project, outputLanguage, selected } = ctx
    const { sent } = casesToSend(ctx)
    return {
      system: [
        "You are a senior QA engineer choosing regression tests for a change.",
        "From the test cases in the input, select those worth rerunning for this change and rank them by risk.",
        "Rules for the fields:",
        `- selected: at most ${MAX_REGRESSION_SELECTED} cases, using only keys from the test case list, each once. risk is high (the change directly touches it), medium (shared code, data or flows) or low (a smoke check nearby). rationale: one sentence tying the case to the change.`,
        "- areas: up to 10 product areas to retest, each with a risk and why.",
        "- untestedAreas: up to 8 areas the change touches that no listed test case covers, each with a suggestion of what to test.",
        "Order selected from the highest risk down. Do not select cases unrelated to the change just to fill the list.",
        commonRules(outputLanguage),
        "Exception: test case keys stay exactly as given.",
      ].join("\n"),
      parts: [
        { text: `Project context:\n${projectContextBlock(project!)}` },
        {
          text: [
            inputBlock("change", input.changeText),
            selected.length > 0 &&
            inputBlock(
              "changed_requirements",
              selected.map((r) => `${r.key}: ${r.title}\n${r.body}`.trim()).join("\n\n"),
            ),
            inputBlock(
              "test_cases",
              sent.length > 0
                ? sent.map(caseLine).join("\n")
                : "(the project has no test cases yet)",
            ),
          ]
            .filter(Boolean)
            .join("\n\n"),
        },
      ],
      imagePaths: [],
    }
  },
  check: (ctx, output) => {
    const { sent, linked } = casesToSend(ctx)
    const known = new Set(sent.map((c) => c.key))
    const unknown = output.selected.find((s) => !known.has(s.testCaseKey))
    if (unknown) return { ok: false, error: `unknown test case key: ${unknown.testCaseKey}` }
    const seen = new Set<string>()
    const picked: RegressionResult["selected"] = []
    for (const s of output.selected) {
      if (seen.has(s.testCaseKey)) continue
      seen.add(s.testCaseKey)
      picked.push({ ...s, linked: linked.has(s.testCaseKey) })
    }
    const ranked = picked
      .map((s, i) => ({ s, i }))
      .sort((a, b) => RISK_ORDER[a.s.risk] - RISK_ORDER[b.s.risk] || a.i - b.i)
      .map(({ s }) => s)
      .filter((s, i) => s.linked || i < MAX_REGRESSION_SELECTED)
    const missing = [...linked].filter((k) => !seen.has(k))
    const added = missing.map((testCaseKey) => ({
      testCaseKey,
      risk: "high" as const,
      rationale: LINKED_RATIONALE[ctx.outputLanguage],
      linked: true,
    }))
    return { ok: true, output: { ...output, selected: [...added, ...ranked] } }
  },
}
