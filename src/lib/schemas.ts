import { z } from "zod"
import type { CodegenTarget, Framework } from "@shared/codegen.ts"
import type { ApiSuiteResult, DebugAnalysis, HttpMethod, RegressionResult } from "@shared/tasks.ts"
import type { DataRow, DesignedRow, FieldDef } from "@shared/testdata.ts"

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
  /** Object path in the private "screenshots" bucket: {uid}/{projectId}/{uuid}.{ext}. */
  storagePath: z.string(),
  /** Short-lived signed URL for display; empty when it could not be created. */
  url: z.string(),
  caption: z.string(),
})
export type ProjectAsset = z.infer<typeof projectAssetSchema>

export {
  bugReportDraftSchema,
  prioritySchema,
  severitySchema,
  techniqueSchema,
  testTypeSchema,
  type BugReportDraft,
  type Priority,
  type Severity,
  type Technique,
  type TestType,
} from "@shared/tasks.ts"
import type { RequirementReview } from "@shared/tasks.ts"
import {
  prioritySchema,
  severitySchema,
  techniqueSchema,
  testTypeSchema,
  type Technique,
} from "@shared/tasks.ts"

/** Bug tracker statuses (SPEC 5.1a); any status may follow any other. */
export const BUG_STATUSES = [
  "new",
  "in_progress",
  "ready_for_retest",
  "closed",
  "reopened",
  "rejected",
] as const
export const bugStatusSchema = z.enum(BUG_STATUSES)
export type BugStatus = z.infer<typeof bugStatusSchema>

/**
 * A saved report. Looser than the model output: manual entries may leave fields
 * empty (SPEC 4.4), only the title is required.
 */
export const bugReportSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  rawNotes: z.string(),
  title: z.string().min(1).max(120),
  steps: z.array(z.string()),
  expected: z.string(),
  actual: z.string(),
  environment: z.string(),
  severity: severitySchema,
  priority: prioritySchema,
  notesForReporter: z.array(z.string()),
  assetIds: z.array(z.string()).default([]),
  generated: z.boolean().default(false),
  /** BUG-n, unique per project, assigned in code on first save (SPEC 5.1a). */
  key: z.string(),
  status: bugStatusSchema,
  statusChangedAt: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type BugReport = z.infer<typeof bugReportSchema>

export const bugStatusChangeSchema = z.object({
  id: z.string(),
  bugId: z.string(),
  fromStatus: bugStatusSchema.nullable(),
  toStatus: bugStatusSchema,
  createdAt: z.string(),
})
export type BugStatusChange = z.infer<typeof bugStatusChangeSchema>

export const requirementSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  key: z.string(),
  title: z.string(),
  body: z.string(),
})
export type Requirement = z.infer<typeof requirementSchema>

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

export const TECHNIQUE_SHORT: Record<Technique, string> = {
  equivalence_partitioning: "EP",
  boundary_value_analysis: "BVA",
  decision_table: "DT",
  state_transition: "ST",
  error_guessing: "EG",
  other: "Other",
}

/** A saved Requirement Reviewer run (SPEC 5.5). */
export interface GeneratedCodeRecord {
  id: string
  projectId: string
  testCaseIds: string[]
  scenarioText: string
  target: CodegenTarget
  platform: Platform
  framework: Framework
  structureText: string
  /** Files as saved, requirements.txt included. */
  files: { path: string; content: string }[]
  result: { assumptions: string[]; locatorWarnings: string[] }
  outputLanguage: "en" | "pl"
  createdAt: string
}

export interface DebugSessionRecord {
  id: string
  projectId: string
  platform: Platform
  input: { code: string; error: string; logs: string; assetId: string | null }
  result: DebugAnalysis
  outputLanguage: "en" | "pl"
  createdAt: string
}

/** A picked operation as saved with an API suite (details are not kept). */
export interface SavedApiOperation {
  id: string
  method: HttpMethod
  path: string
  summary: string
  statuses: number[]
  secured: boolean
}

export interface ApiSuiteRecord {
  id: string
  projectId: string
  sourceKind: "openapi" | "curl"
  sourceText: string
  title: string
  baseUrl: string
  operations: SavedApiOperation[]
  result: ApiSuiteResult
  outputLanguage: "en" | "pl"
  createdAt: string
}

export interface TestDataSetRecord {
  id: string
  projectId: string
  fields: FieldDef[]
  purpose: string
  validRows: DataRow[]
  boundaryRows: DesignedRow[]
  invalidRows: DesignedRow[]
  notes: string[]
  aiUsed: boolean
  outputLanguage: "en" | "pl"
  createdAt: string
}

export interface RegressionRunRecord {
  id: string
  projectId: string
  changeText: string
  requirementIds: string[]
  result: RegressionResult
  outputLanguage: "en" | "pl"
  createdAt: string
}

export interface RequirementReviewRecord {
  id: string
  projectId: string
  requirementId: string | null
  /** Key of the linked requirement, when it still exists. */
  requirementKey: string | null
  inputText: string
  result: RequirementReview
  outputLanguage: "en" | "pl"
  createdAt: string
}
