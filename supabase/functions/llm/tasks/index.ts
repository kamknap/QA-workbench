import type { TaskName } from "../../_shared/tasks.ts"
import { apiGenerate } from "./api-generate.ts"
import { bugReportPolish } from "./bug-report-polish.ts"
import { codegenGenerate } from "./codegen-generate.ts"
import { debugAnalyze } from "./debug-analyze.ts"
import { regressionSelect } from "./regression-select.ts"
import { requirementsReview } from "./requirements-review.ts"
import { requirementsSuggest } from "./requirements-suggest.ts"
import { scenariosGenerate } from "./scenarios-generate.ts"
import { systemPing } from "./system-ping.ts"
import { testdataGenerate } from "./testdata-generate.ts"
import type { TaskDefinition } from "./types.ts"

/** Server-side task registry: the only tasks the function accepts (SPEC 2.1 step 2). */
export const tasks: { [T in TaskName]: TaskDefinition<T> } = {
  "system.ping": systemPing,
  "bug_report.polish": bugReportPolish,
  "requirements.suggest": requirementsSuggest,
  "scenarios.generate": scenariosGenerate,
  "requirements.review": requirementsReview,
  "codegen.generate": codegenGenerate,
  "debug.analyze": debugAnalyze,
  "api.generate": apiGenerate,
  "testdata.generate": testdataGenerate,
  "regression.select": regressionSelect,
}
