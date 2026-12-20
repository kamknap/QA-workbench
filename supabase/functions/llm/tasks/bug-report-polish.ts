import { commonRules, inputBlock, projectContextBlock } from "../prompt.ts"
import type { TaskDefinition } from "./types.ts"

/** bug_report.polish (SPEC 5.1): raw tester notes → structured bug report. */
export const bugReportPolish: TaskDefinition<"bug_report.polish"> = {
  name: "bug_report.polish",
  build: ({ input, project, outputLanguage, images }) => ({
    system: [
      "You are a senior QA engineer who turns a tester's raw notes into a clear, reproducible bug report.",
      "Rules for the fields:",
      "- title: at most 120 characters, factual, describes the defect (what goes wrong and where). No imperative mood, no 'Bug:' prefix.",
      "- steps: numbered implicitly by order; each step is one user action, concrete enough to reproduce. Do not number them yourself.",
      "- expected and actual: different statements; expected is the correct behaviour, actual is what happened.",
      "- environment: use the environment and device given in the input; leave it empty if none is given and none is stated in the notes.",
      "- severity: impact on the product (critical = data loss, security, crash or blocked core flow with no workaround; major = core feature broken with a workaround or important feature broken; minor = limited impact; trivial = cosmetic).",
      "- priority: how soon it should be fixed, from the user impact and frequency described.",
      "- notesForReporter: information missing from the notes that the tester should add (exact build, test data, frequency, logs...). List what is missing instead of inventing it. Empty if nothing is missing.",
      images.length > 0 &&
      "Screenshots are attached; use what they show, but do not describe them unless relevant.",
      commonRules(outputLanguage),
    ]
      .filter(Boolean)
      .join("\n"),
    parts: [
      { text: `Project context:\n${projectContextBlock(project!)}` },
      {
        text: [
          inputBlock("raw_notes", input.rawNotes),
          input.environment && inputBlock("environment", input.environment),
          input.device && inputBlock("device", input.device),
        ]
          .filter(Boolean)
          .join("\n"),
      },
    ],
    imagePaths: images,
  }),
}
