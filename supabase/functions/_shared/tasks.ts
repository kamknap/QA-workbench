/**
 * Contract of the llm Edge Function (SPEC 2.1), shared by the function (Deno)
 * and the browser client (Vite alias @shared). Input and output of every task
 * are Zod schemas; the function validates both, the client validates the output
 * again before rendering it.
 */
import { z } from "zod"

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

export interface LlmUsageInfo {
  inputTokens: number
  outputTokens: number
  durationMs: number
  model: string
  mock: boolean
}

export type LlmResponse<T = unknown> =
  | { data: T; usage: LlmUsageInfo }
  | { error: { code: LlmErrorCode; message: string; retryAfter?: number } }
