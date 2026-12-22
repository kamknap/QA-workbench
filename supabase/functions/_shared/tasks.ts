/**
 * Contract of the llm Edge Function (SPEC 2.1), shared by the function (Deno)
 * and the browser client (Vite alias @shared). Input and output of every task
 * are Zod schemas; the function validates both, the client validates the output
 * again before rendering it.
 */
import { z } from "zod"
import { fieldDefSchema, MAX_FIELDS, MAX_VALID_ROWS } from "./testdata.ts"
import { CODEGEN_TARGETS, type CodegenTarget } from "./codegen.ts"

export const outputLanguageSchema = z.enum(["en", "pl"])
export type OutputLanguage = z.infer<typeof outputLanguageSchema>

export const severitySchema = z.enum(["critical", "major", "minor", "trivial"])
export type Severity = z.infer<typeof severitySchema>
export const prioritySchema = z.enum(["highest", "high", "medium", "low", "lowest"])
export type Priority = z.infer<typeof prioritySchema>

/** Max images per request and bytes per image (SPEC 2.1 step 5). */
export const MAX_IMAGES = 5
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024

// ---- system.ping ------------------------------------------------------------

export const pingInputSchema = z.object({}).strict()
export const pingOutputSchema = z.object({ ok: z.literal(true) })

// ---- bug_report.polish (SPEC 5.1) --------------------------------------------

export const bugReportPolishInputSchema = z
  .object({
    rawNotes: z.string().trim().min(1).max(8000),
    /** Environment and device picked from the project context, as display text. */
    environment: z.string().max(500).default(""),
    device: z.string().max(500).default(""),
    /** project_assets ids; the function loads the images from Storage. */
    assetIds: z.array(z.uuid()).max(MAX_IMAGES).default([]),
  })
  .strict()
export type BugReportPolishInput = z.input<typeof bugReportPolishInputSchema>

export const bugReportDraftSchema = z.object({
  title: z.string().trim().min(1).max(120),
  steps: z.array(z.string().trim().min(1)).min(1).max(30),
  expected: z.string().trim().min(1),
  actual: z.string().trim().min(1),
  environment: z.string(),
  severity: severitySchema,
  priority: prioritySchema,
  notesForReporter: z.array(z.string()),
})
export type BugReportDraft = z.infer<typeof bugReportDraftSchema>

/** Rules code can check and the model sometimes breaks (SPEC 5.1 acceptance). */
export const bugReportOutputSchema = bugReportDraftSchema.refine(
  (d) => d.expected.trim().toLowerCase() !== d.actual.trim().toLowerCase(),
  { message: "expected and actual must differ", path: ["actual"] },
)

// ---- requirements.suggest (SPEC 5.0a) ------------------------------------------

/** Suggestions per call (owner's choice in the Stage 2 plan). */
export const SUGGESTIONS_PER_CALL = 3

export const requirementSuggestInputSchema = z
  .object({
    /** Optional focus from the user ("checkout only", "admin role"...). */
    hint: z.string().trim().max(1000).default(""),
    assetIds: z.array(z.uuid()).max(MAX_IMAGES).default([]),
    /** Titles already shown in this session (kept or dropped): not to be proposed again. */
    exclude: z.array(z.string().trim().min(1).max(200)).max(100).default([]),
    /** "Rewrite": one new version of this suggestion, following the user's details. */
    rewrite: z
      .object({
        title: z.string().trim().min(1).max(200),
        body: z.string().max(4000),
        details: z.string().trim().max(2000),
      })
      .strict()
      .nullable()
      .default(null),
  })
  .strict()
export type RequirementSuggestInput = z.input<typeof requirementSuggestInputSchema>

export const requirementSuggestionSchema = z.object({
  title: z.string().trim().min(1).max(120),
  /** User story and acceptance criteria, plain text. */
  body: z.string().trim().min(1).max(3000),
})
export type RequirementSuggestion = z.infer<typeof requirementSuggestionSchema>

export const requirementSuggestOutputSchema = z.object({
  suggestions: z.array(requirementSuggestionSchema).min(1).max(SUGGESTIONS_PER_CALL),
})

// ---- scenarios.generate (SPEC 5.2) ----------------------------------------------

export const testTypeSchema = z.enum(["positive", "negative", "boundary"])
export type TestType = z.infer<typeof testTypeSchema>
export const techniqueSchema = z.enum([
  "equivalence_partitioning",
  "boundary_value_analysis",
  "decision_table",
  "state_transition",
  "error_guessing",
  "other",
])
export type Technique = z.infer<typeof techniqueSchema>

/** Requirements per generation (owner's choice in the Stage 2 plan). */
export const MAX_SCENARIO_REQUIREMENTS = 5
export const MAX_FIELD_RULES = 10
export const depthSchema = z.enum(["smoke", "standard", "thorough"])
export type Depth = z.infer<typeof depthSchema>
/** Test cases per call for each depth (owner's choice in the Stage 2 plan). */
export const DEPTH_CASES: Record<Depth, { min: number; max: number }> = {
  smoke: { min: 3, max: 5 },
  standard: { min: 6, max: 10 },
  thorough: { min: 10, max: 20 },
}

const fieldName = z.string().trim().min(1).max(80)
export const fieldRuleSchema = z.discriminatedUnion("kind", [
  z
    .object({
      name: fieldName,
      kind: z.literal("range"),
      min: z.number().finite(),
      max: z.number().finite(),
      step: z.number().positive().finite().optional(),
    })
    .strict()
    .refine((r) => r.min <= r.max, { message: "min must not be greater than max" }),
  z
    .object({
      name: fieldName,
      kind: z.literal("values"),
      values: z.array(z.string().trim().min(1).max(100)).min(1).max(30),
    })
    .strict(),
])

export const scenariosGenerateInputSchema = z
  .object({
    /** Saved requirements (ids); the function loads their text through RLS. */
    requirementIds: z.array(z.uuid()).max(MAX_SCENARIO_REQUIREMENTS).default([]),
    /** Pasted user story or requirement, when no saved requirement is picked. */
    story: z.string().trim().max(8000).default(""),
    techniques: z
      .array(techniqueSchema.exclude(["other"]))
      .min(1)
      .max(5),
    depth: depthSchema,
    /** BVA and EP values are computed from these in code (SPEC 5.2). */
    fieldRules: z.array(fieldRuleSchema).max(MAX_FIELD_RULES).default([]),
    assetIds: z.array(z.uuid()).max(MAX_IMAGES).default([]),
  })
  .strict()
  .refine((i) => i.requirementIds.length > 0 || i.story !== "", {
    message: "Pick a saved requirement or paste a story.",
    path: ["story"],
  })
export type ScenariosGenerateInput = z.input<typeof scenariosGenerateInputSchema>

export const generatedTestCaseSchema = z.object({
  title: z.string().trim().min(1).max(200),
  preconditions: z.string().trim().max(2000),
  steps: z
    .array(
      z.object({
        action: z.string().trim().min(1).max(1000),
        data: z.string().trim().max(1000),
        expected: z.string().trim().min(1).max(1000),
      }),
    )
    .min(1)
    .max(20),
  type: testTypeSchema,
  technique: techniqueSchema,
  priority: prioritySchema,
  tags: z.array(z.string().trim().min(1).max(40)).max(8),
  /** Keys of the input requirements this case covers; empty for a pasted story. */
  requirementKeys: z.array(z.string().regex(/^REQ-[0-9]+$/)).max(MAX_SCENARIO_REQUIREMENTS),
  /** One line: how the technique was applied. */
  rationale: z.string().trim().min(1).max(300),
})
export type GeneratedTestCase = z.infer<typeof generatedTestCaseSchema>

/** Count per depth and requirement keys are checked against the input by the task. */
export const scenariosGenerateOutputSchema = z.object({
  cases: z.array(generatedTestCaseSchema).min(1).max(DEPTH_CASES.thorough.max),
})

// ---- requirements.review (SPEC 5.5) --------------------------------------------

export const MAX_REVIEW_TEXT = 8000
export const reviewIssueTypeSchema = z.enum([
  "ambiguity",
  "missing_acceptance_criteria",
  "contradiction",
  "untestable",
  "missing_non_functional",
  "unhandled_edge_case",
])
export type ReviewIssueType = z.infer<typeof reviewIssueTypeSchema>

export const requirementReviewInputSchema = z
  .object({
    /** The requirement text (a saved requirement's title and body, or pasted text). */
    text: z.string().trim().min(1).max(MAX_REVIEW_TEXT),
    assetIds: z.array(z.uuid()).max(MAX_IMAGES).default([]),
  })
  .strict()
export type RequirementReviewInput = z.input<typeof requirementReviewInputSchema>

export const reviewIssueSchema = z.object({
  type: reviewIssueTypeSchema,
  /** Exact words from the text; empty when the issue is about something missing. */
  quote: z.string().trim().max(500),
  explanation: z.string().trim().min(1).max(1000),
  /** In the output language, like the other fields (owner decision 2026-12-22). */
  questionForClient: z.string().trim().min(1).max(500),
})
export type ReviewIssue = z.infer<typeof reviewIssueSchema>

export const acceptanceCriterionSchema = z.object({
  given: z.string().trim().min(1).max(500),
  when: z.string().trim().min(1).max(500),
  then: z.string().trim().min(1).max(500),
})
export type AcceptanceCriterion = z.infer<typeof acceptanceCriterionSchema>

/** Quotes are checked against the input text by the task. */
export const requirementReviewOutputSchema = z.object({
  issues: z.array(reviewIssueSchema).max(15),
  suggestedAcceptanceCriteria: z.array(acceptanceCriterionSchema).max(10),
  testabilityScore: z.number().int().min(1).max(5),
  testabilityJustification: z.string().trim().min(1).max(1000),
})
export type RequirementReview = z.infer<typeof requirementReviewOutputSchema>

// ---- codegen.generate (SPEC 5.6) -----------------------------------------------

export const MAX_CODEGEN_CASES = 5
export const MAX_STRUCTURE = 30000
export const codegenTargetSchema = z.enum(CODEGEN_TARGETS)
export type { CodegenTarget }

export const codegenInputSchema = z
  .object({
    /** Saved test cases (ids); the function loads them through RLS. */
    testCaseIds: z.array(z.uuid()).max(MAX_CODEGEN_CASES).default([]),
    /** Free scenario text, when no saved test case is picked. */
    scenario: z.string().trim().max(8000).default(""),
    target: codegenTargetSchema,
    /**
     * The screen's structure: HTML (web, Electron; cleaned by the client), a
     * pywinauto print_control_identifiers() dump or Accessibility Insights export
     * (Windows), Appium page source XML (Android, iOS).
     */
    structure: z.string().trim().max(MAX_STRUCTURE).default(""),
    /** Web: where the app runs, written into conftest.py; may be empty. */
    baseUrl: z.union([z.literal(""), z.url().max(500)]).default(""),
    /**
     * Desktop and mobile: the app to start (executable path, Android package and
     * activity, iOS bundle id), written into conftest.py; may be empty.
     */
    app: z.string().trim().max(500).default(""),
  })
  .strict()
  .refine((i) => i.testCaseIds.length > 0 || i.scenario !== "", {
    message: "Pick a saved test case or paste a scenario.",
    path: ["scenario"],
  })
export type CodegenInput = z.input<typeof codegenInputSchema>

export const codeFileSchema = z.object({
  path: z.string().trim().min(1).max(120),
  /** May be empty (pages/__init__.py). */
  content: z.string().max(30000),
})

/** Paths, test case keys and locators are checked against the input by the task. */
export const codegenOutputSchema = z.object({
  files: z.array(codeFileSchema).min(1).max(10),
  /** What the code takes for granted (in the output language). */
  assumptions: z.array(z.string().trim().min(1).max(500)).max(10),
  /** Fragile or placeholder locators, missing ids (in the output language). */
  locatorWarnings: z.array(z.string().trim().min(1).max(500)).max(20),
})
export type CodegenOutput = z.infer<typeof codegenOutputSchema>

// ---- debug.analyze (SPEC 5.7) ---------------------------------------------------

export const MAX_DEBUG_CODE = 20000
export const MAX_DEBUG_ERROR = 10000
export const MAX_DEBUG_LOGS = 10000

export const debugCategorySchema = z.enum([
  "timing_flaky",
  "locator",
  "test_data",
  "environment",
  "product_bug",
  "test_logic",
])
export type DebugCategory = z.infer<typeof debugCategorySchema>

export const debugAnalyzeInputSchema = z
  .object({
    platform: z.enum(["web", "desktop", "mobile"]),
    /** The failing test's code (optional). */
    code: z.string().trim().max(MAX_DEBUG_CODE).default(""),
    /** Error message or stack trace (required). */
    error: z.string().trim().min(1).max(MAX_DEBUG_ERROR),
    /** Logs around the failure (optional). */
    logs: z.string().trim().max(MAX_DEBUG_LOGS).default(""),
    /** One optional project screenshot of the failure. */
    assetIds: z.array(z.uuid()).max(1).default([]),
  })
  .strict()
export type DebugAnalyzeInput = z.input<typeof debugAnalyzeInputSchema>

/** Evidence quotes are checked against the code, error and logs by the task. */
export const debugAnalyzeOutputSchema = z.object({
  category: debugCategorySchema,
  /** 0 (a guess) to 1 (certain). */
  confidence: z.number().min(0).max(1),
  explanation: z.string().trim().min(1).max(2000),
  /** Exact lines or phrases from the input that support the diagnosis. */
  evidence: z.array(z.string().trim().min(1).max(500)).min(1).max(6),
  /** "code": fix is Python code (English); "steps": fix is a list of steps. */
  fixKind: z.enum(["code", "steps"]),
  fix: z.string().trim().min(1).max(8000),
  howToVerify: z.string().trim().min(1).max(1000),
  prevention: z.string().trim().min(1).max(1000),
})
export type DebugAnalysis = z.infer<typeof debugAnalyzeOutputSchema>

// ---- api.generate (SPEC 5.8) ---------------------------------------------------

export const HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"] as const
export const httpMethodSchema = z.enum(HTTP_METHODS)
export type HttpMethod = z.infer<typeof httpMethodSchema>

/** Operations per generation (owner's choice in the Stage 5 plan). */
export const MAX_API_OPERATIONS = 10
export const MAX_API_DETAILS = 6000
export const MAX_API_CASES = 60

/** One operation picked by the user; `details` is a summary computed in code. */
export const apiOperationInputSchema = z.object({
  method: httpMethodSchema,
  path: z.string().trim().min(1).max(500),
  summary: z.string().trim().max(500).default(""),
  /** Parameters, body schema, responses, security and boundary values, as text. */
  details: z.string().max(MAX_API_DETAILS).default(""),
})
export type ApiOperationInput = z.input<typeof apiOperationInputSchema>

export const apiGenerateInputSchema = z.object({
  sourceKind: z.enum(["openapi", "curl"]),
  baseUrl: z.string().trim().max(500).default(""),
  operations: z.array(apiOperationInputSchema).min(1).max(MAX_API_OPERATIONS),
  /** What to focus on, in the user's words. */
  focus: z.string().trim().max(1000).default(""),
})

export const apiCategorySchema = z.enum([
  "positive",
  "validation",
  "auth",
  "boundary",
  "not_found",
  "other",
])
export type ApiCategory = z.infer<typeof apiCategorySchema>

const nameValueSchema = z.object({
  name: z.string().trim().min(1).max(100),
  value: z.string().max(2000),
})

/** Dot path into the JSON response: `id`, `user.email`, `items.0.id`; empty = whole body. */
export const JSON_PATH_RE = /^$|^[A-Za-z0-9_$-]+(\.[A-Za-z0-9_$-]+)*$/
export const apiAssertionSchema = z.object({
  path: z.string().trim().max(200),
  check: z.enum(["exists", "equals", "type"]),
  /** equals: a JSON literal (`"abc"`, `5`, `true`); type: one of the JSON type names; exists: "". */
  expected: z.string().max(500),
})
export type ApiAssertion = z.infer<typeof apiAssertionSchema>
export const JSON_TYPES = ["string", "number", "boolean", "object", "array", "null"] as const

export const apiTestCaseSchema = z.object({
  title: z.string().trim().min(1).max(200),
  method: httpMethodSchema,
  /** The operation's path as given in the input, with {templates} kept. */
  path: z.string().trim().min(1).max(500),
  category: apiCategorySchema,
  pathParams: z.array(nameValueSchema).max(10),
  query: z.array(nameValueSchema).max(20),
  headers: z.array(nameValueSchema).max(20),
  /** JSON request body as text; empty for none. */
  body: z.string().max(8000),
  expectedStatus: z.number().int().min(100).max(599),
  assertions: z.array(apiAssertionSchema).max(5),
})
export type ApiTestCase = z.infer<typeof apiTestCaseSchema>

export const apiGenerateOutputSchema = z.object({
  testCases: z.array(apiTestCaseSchema).min(1).max(MAX_API_CASES),
  notes: z.array(z.string().trim().min(1).max(500)).max(5),
})
export type ApiSuiteResult = z.infer<typeof apiGenerateOutputSchema>

// ---- testdata.generate (SPEC 5.9) ----------------------------------------------

export const testDataInputSchema = z.object({
  fields: z.array(fieldDefSchema).min(1).max(MAX_FIELDS),
  /** What the data is for, in the user's words ("Polish customers of a shop"). */
  purpose: z.string().trim().max(500).default(""),
  count: z.number().int().min(1).max(MAX_VALID_ROWS),
})

export const testDataOutputSchema = z.object({
  /** Valid rows only; each row has one value per field, in the input order, as text. */
  rows: z
    .array(z.array(z.string().max(2000)).max(MAX_FIELDS))
    .min(1)
    .max(MAX_VALID_ROWS + 10),
  notes: z.array(z.string().trim().min(1).max(300)).max(5),
})
export type TestDataResult = z.infer<typeof testDataOutputSchema>

// ---- regression.select (SPEC 5.10) ---------------------------------------------

/** Test cases sent to the model, newest first (owner's choice in the Stage 5 plan). */
export const MAX_REGRESSION_CASES = 300
/** Test cases the function loads, so cases linked to picked requirements are never cut. */
export const LIBRARY_LOAD_LIMIT = 2000
export const MAX_REGRESSION_SELECTED = 50
export const MAX_CHANGE_TEXT = 10000

export const regressionInputSchema = z.object({
  /** Changelog, release notes or a description of the change. */
  changeText: z.string().trim().min(1).max(MAX_CHANGE_TEXT),
  /** Requirements the change touches; their linked test cases are always selected. */
  requirementIds: z.array(z.uuid()).max(20).default([]),
})

export const riskSchema = z.enum(["high", "medium", "low"])
export type Risk = z.infer<typeof riskSchema>

export const regressionOutputSchema = z.object({
  selected: z
    .array(
      z.object({
        testCaseKey: z.string().regex(/^TC-[0-9]{3,}$/),
        risk: riskSchema,
        rationale: z.string().trim().min(1).max(300),
        /** Set by code for cases linked to a picked requirement. */
        linked: z.boolean().optional(),
      }),
    )
    .max(MAX_REGRESSION_SELECTED + 20),
  areas: z
    .array(
      z.object({
        area: z.string().trim().min(1).max(120),
        risk: riskSchema,
        rationale: z.string().trim().min(1).max(300),
      }),
    )
    .max(10),
  untestedAreas: z
    .array(
      z.object({
        area: z.string().trim().min(1).max(120),
        suggestion: z.string().trim().min(1).max(400),
      }),
    )
    .max(8),
})
export type RegressionResult = z.infer<typeof regressionOutputSchema>

// ---- registry ---------------------------------------------------------------

export const taskContracts = {
  "system.ping": { input: pingInputSchema, output: pingOutputSchema, needsProject: false },
  "bug_report.polish": {
    input: bugReportPolishInputSchema,
    output: bugReportOutputSchema,
    needsProject: true,
  },
  "requirements.suggest": {
    input: requirementSuggestInputSchema,
    output: requirementSuggestOutputSchema,
    needsProject: true,
  },
  "scenarios.generate": {
    input: scenariosGenerateInputSchema,
    output: scenariosGenerateOutputSchema,
    needsProject: true,
  },
  "requirements.review": {
    input: requirementReviewInputSchema,
    output: requirementReviewOutputSchema,
    needsProject: true,
  },
  "codegen.generate": {
    input: codegenInputSchema,
    output: codegenOutputSchema,
    needsProject: true,
  },
  "debug.analyze": {
    input: debugAnalyzeInputSchema,
    output: debugAnalyzeOutputSchema,
    needsProject: true,
  },
  "api.generate": {
    input: apiGenerateInputSchema,
    output: apiGenerateOutputSchema,
    needsProject: true,
  },
  "testdata.generate": {
    input: testDataInputSchema,
    output: testDataOutputSchema,
    needsProject: true,
  },
  "regression.select": {
    input: regressionInputSchema,
    output: regressionOutputSchema,
    needsProject: true,
  },
} as const

export type TaskName = keyof typeof taskContracts
export const taskNames = Object.keys(taskContracts) as TaskName[]
export type TaskOutput<T extends TaskName> = z.infer<(typeof taskContracts)[T]["output"]>
export type TaskInput<T extends TaskName> = z.input<(typeof taskContracts)[T]["input"]>

export const llmRequestSchema = z.object({
  task: z.string(),
  projectId: z.uuid().nullable().default(null),
  input: z.unknown(),
  outputLanguage: outputLanguageSchema,
})
export type LlmRequest = z.input<typeof llmRequestSchema>

export const llmErrorCodes = [
  "unauthorized",
  "forbidden",
  "bad_request",
  "unknown_task",
  "project_not_found",
  "confidential_project",
  "local_limit",
  "rate_limited",
  "invalid_model_output",
  "provider_error",
  "not_configured",
] as const
export type LlmErrorCode = (typeof llmErrorCodes)[number]

/**
 * Why a `rate_limited` failure happened: Gemini's per-minute or daily quota (429),
 * a 429 without quota details, the model overloaded (503), or no answer in time.
 */
export const llmLimitReasons = ["minute", "daily", "unknown", "overloaded", "timeout"] as const
export type LlmLimitReason = (typeof llmLimitReasons)[number]

export interface LlmErrorBody {
  code: LlmErrorCode
  message: string
  /** Seconds Gemini asked to wait, when it said so. */
  retryAfter?: number
  reason?: LlmLimitReason
  /** Gemini's own error text, shown as plain text for diagnosis. */
  detail?: string
}

export interface LlmUsageInfo {
  inputTokens: number
  outputTokens: number
  durationMs: number
  model: string
  mock: boolean
}

export type LlmResponse<T = unknown> = { data: T; usage: LlmUsageInfo } | { error: LlmErrorBody }
