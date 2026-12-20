import { z } from "zod"

/**
 * Domain schemas. In Stage 0 they validate the mock data; from Stage 1 they are
 * the contract for Supabase rows and LLM task output.
 */

export const platformSchema = z.enum(["web", "desktop", "mobile"])
export type Platform = z.infer<typeof platformSchema>

export const projectSchema = z.object({
  id: z.string(),
  name: z.string().min(1),
  description: z.string(),
  platform: platformSchema,
  glossary: z.array(z.object({ term: z.string(), definition: z.string() })),
  roles: z.array(z.object({ name: z.string(), description: z.string() })),
  environments: z.array(z.object({ name: z.string(), details: z.string() })),
  /** Devices, browsers and OS versions under test (SPEC 4.2). */
  devices: z.array(z.object({ name: z.string(), details: z.string() })),
  isConfidential: z.boolean(),
  updatedAt: z.string(),
})
export type Project = z.infer<typeof projectSchema>

export const projectAssetSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  url: z.string(),
  caption: z.string(),
})
export type ProjectAsset = z.infer<typeof projectAssetSchema>

export const severitySchema = z.enum(["critical", "major", "minor", "trivial"])
export type Severity = z.infer<typeof severitySchema>
export const prioritySchema = z.enum(["highest", "high", "medium", "low", "lowest"])
export type Priority = z.infer<typeof prioritySchema>

/** Output of the `bug_report.polish` task (SPEC 5.1). */
export const bugReportDraftSchema = z.object({
  title: z.string().min(1).max(120),
  steps: z.array(z.string().min(1)).min(1),
  expected: z.string().min(1),
  actual: z.string().min(1),
  environment: z.string(),
  severity: severitySchema,
  priority: prioritySchema,
  notesForReporter: z.array(z.string()),
})
export type BugReportDraft = z.infer<typeof bugReportDraftSchema>

export const bugReportSchema = bugReportDraftSchema.extend({
  id: z.string(),
  projectId: z.string(),
  rawNotes: z.string(),
  createdAt: z.string(),
})
export type BugReport = z.infer<typeof bugReportSchema>

export const requirementSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  key: z.string(),
  title: z.string(),
  body: z.string(),
})
export type Requirement = z.infer<typeof requirementSchema>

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
export const testStatusSchema = z.enum(["draft", "approved"])
export type TestStatus = z.infer<typeof testStatusSchema>

export const testCaseSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  key: z.string(),
  title: z.string(),
  preconditions: z.string(),
  steps: z.array(z.object({ action: z.string(), data: z.string(), expected: z.string() })).min(1),
  type: testTypeSchema,
  technique: techniqueSchema,
  priority: prioritySchema,
  tags: z.array(z.string()),
  status: testStatusSchema,
  generated: z.boolean(),
  requirementKeys: z.array(z.string()),
  rationale: z.string(),
})
export type TestCase = z.infer<typeof testCaseSchema>

export const requirementTestLinkSchema = z.object({
  requirementId: z.string(),
  testCaseId: z.string(),
})
export type RequirementTestLink = z.infer<typeof requirementTestLinkSchema>

export const llmUsageSchema = z.object({
  task: z.string(),
  status: z.enum(["ok", "error", "rate_limited"]),
  inputTokens: z.number().int(),
  outputTokens: z.number().int(),
  durationMs: z.number().int(),
  createdAt: z.string(),
})
export type LlmUsage = z.infer<typeof llmUsageSchema>

export const TECHNIQUE_LABELS: Record<Technique, string> = {
  equivalence_partitioning: "Equivalence partitioning",
  boundary_value_analysis: "Boundary value analysis",
  decision_table: "Decision table",
  state_transition: "State transition",
  error_guessing: "Error guessing",
  other: "Other",
}

export const TECHNIQUE_SHORT: Record<Technique, string> = {
  equivalence_partitioning: "EP",
  boundary_value_analysis: "BVA",
  decision_table: "DT",
  state_transition: "ST",
  error_guessing: "EG",
  other: "Other",
}
