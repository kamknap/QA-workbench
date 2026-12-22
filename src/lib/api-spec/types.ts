import type { HttpMethod } from "@shared/tasks.ts"

export interface NameValue {
  name: string
  value: string
}

/** One API operation the user can pick, read from OpenAPI or curl in code. */
export interface ApiOperation {
  /** `${method} ${path}`, unique within a source. */
  id: string
  method: HttpMethod
  path: string
  summary: string
  /** Parameters, body, responses, security and boundary values, as prompt text. */
  details: string
  /** Statuses the documentation lists; empty when unknown (curl). */
  statuses: number[]
  secured: boolean
}

export type SourceKind = "openapi" | "curl"

export type ParseErrorCode = "empty" | "invalid" | "swagger2" | "notOpenApi" | "noOperations"

export type ParseResult =
  | {
      ok: true
      kind: SourceKind
      title: string
      baseUrl: string
      operations: ApiOperation[]
      /** Secret values replaced with {{placeholders}}. */
      masked: number
      /** The source with secret values replaced, safe to save. */
      safeText: string
    }
  | { ok: false; error: ParseErrorCode; detail?: string }
