import { parse as parseYaml } from "yaml"
import { HTTP_METHODS, type HttpMethod, MAX_API_DETAILS } from "@shared/tasks.ts"
import type { ApiOperation, ParseResult } from "./types"

type Json = Record<string, unknown>

const isObj = (v: unknown): v is Json => !!v && typeof v === "object" && !Array.isArray(v)
const str = (v: unknown) => (typeof v === "string" ? v : "")
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined)
const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s)

/** Resolves local `$ref`s ("#/components/schemas/User"); cycles and deep nesting stop. */
function makeResolver(doc: Json) {
  const pointer = (ref: string): unknown =>
    ref
      .slice(2)
      .split("/")
      .map((p) => decodeURIComponent(p).replace(/~1/g, "/").replace(/~0/g, "~"))
      .reduce<unknown>((node, key) => (isObj(node) ? node[key] : undefined), doc)
  return function resolve(node: unknown, seen: Set<string> = new Set()): Json {
    let cur = node
    const chain = new Set(seen)
    while (isObj(cur) && typeof cur.$ref === "string") {
      const ref = cur.$ref
      if (!ref.startsWith("#/") || chain.has(ref)) return { recursive: ref }
      chain.add(ref)
      cur = pointer(ref)
    }
    return isObj(cur) ? cur : {}
  }
}

/** Boundary values for a lower and/or upper limit (two-value BVA). */
export function boundsOf(min: number | undefined, max: number | undefined, step: number): number[] {
  const round = (n: number) => Number(n.toFixed(10))
  const values = [
    ...(min !== undefined ? [min - step, min] : []),
    ...(max !== undefined ? [max, max + step] : []),
  ].map(round)
  return [...new Set(values)].sort((a, b) => a - b)
}

interface FieldLine {
  text: string
  bva?: string
}

/** "name (string, required, length 1..50, format email)" and its boundary values. */
function describeSchema(name: string, schema: Json, required: boolean): FieldLine {
  const type = Array.isArray(schema.type)
    ? schema.type.filter((t) => t !== "null").join("|")
    : str(schema.type) || (isObj(schema.properties) ? "object" : "")
  const bits: string[] = [type || "any"]
  if (required) bits.push("required")
  const enumValues = Array.isArray(schema.enum) ? schema.enum.slice(0, 15).map(String) : []
  if (enumValues.length > 0) bits.push(`enum: ${enumValues.join(", ")}`)
  if (schema.format) bits.push(`format ${str(schema.format)}`)
  if (schema.pattern) bits.push(`pattern ${clip(str(schema.pattern), 80)}`)
  let bva: string | undefined
  if (type === "integer" || type === "number") {
    const step = type === "integer" ? 1 : 0.01
    // OpenAPI 3.1 uses numbers for exclusive limits; 3.0 uses booleans.
    let min = num(schema.minimum)
    let max = num(schema.maximum)
    if (num(schema.exclusiveMinimum) !== undefined) min = num(schema.exclusiveMinimum)! + step
    else if (schema.exclusiveMinimum === true && min !== undefined) min += step
    if (num(schema.exclusiveMaximum) !== undefined) max = num(schema.exclusiveMaximum)! - step
    else if (schema.exclusiveMaximum === true && max !== undefined) max -= step
    if (min !== undefined || max !== undefined) {
      bits.push(`range ${min ?? ""}..${max ?? ""}`)
      bva = `${name}: ${boundsOf(min, max, step).join(", ")}`
    }
  } else if (type === "string") {
    const min = num(schema.minLength)
    const max = num(schema.maxLength)
    if (min !== undefined || max !== undefined) {
      bits.push(`length ${min ?? ""}..${max ?? ""}`)
      bva = `${name} length: ${boundsOf(min, max, 1)
        .filter((n) => n >= 0)
        .join(", ")}`
    }
  } else if (type === "array") {
    const min = num(schema.minItems)
    const max = num(schema.maxItems)
    if (min !== undefined || max !== undefined) {
      bits.push(`items ${min ?? ""}..${max ?? ""}`)
      bva = `${name} items: ${boundsOf(min, max, 1)
        .filter((n) => n >= 0)
        .join(", ")}`
    }
  }
  if (schema.recursive) bits.push("recursive")
  return { text: `${name} (${bits.join(", ")})`, bva }
}

/** Flattens an object schema to dotted field lines, three levels deep. */
function schemaFields(
  schema: Json,
  resolve: (n: unknown) => Json,
  prefix = "",
  depth = 0,
  refs: ReadonlySet<string> = new Set(),
): FieldLine[] {
  const seen = new Set(refs)
  if (typeof schema.$ref === "string") seen.add(schema.$ref)
  const s = resolve(schema)
  const merged: Json = { ...s }
  for (const part of [...(Array.isArray(s.allOf) ? s.allOf : [])]) {
    const r = resolve(part)
    merged.properties = {
      ...(isObj(merged.properties) ? merged.properties : {}),
      ...(isObj(r.properties) ? r.properties : {}),
    }
    merged.required = [
      ...(Array.isArray(merged.required) ? merged.required : []),
      ...(Array.isArray(r.required) ? r.required : []),
    ]
  }
  if (!isObj(merged.properties)) {
    if (merged.type === "array" && depth < 3) {
      const items = resolve(merged.items)
      return schemaFields(
        isObj(merged.items) ? merged.items : items,
        resolve,
        prefix ? `${prefix}[]` : "[]",
        depth + 1,
        seen,
      )
    }
    return prefix ? [describeSchema(prefix, merged, false)] : []
  }
  const required = new Set(Array.isArray(merged.required) ? merged.required.map(String) : [])
  return Object.entries(merged.properties).flatMap(([key, raw]) => {
    const name = prefix ? `${prefix}.${key}` : key
    const ref = isObj(raw) && typeof raw.$ref === "string" ? raw.$ref : null
    if (ref && seen.has(ref)) {
      const type = str(resolve(raw).type) || "object"
      return [{ text: `${name} (${type}, recursive)` }]
    }
    const prop = resolve(raw)
    const line = describeSchema(name, prop, required.has(key))
    const nested =
      depth < 2 && (isObj(prop.properties) || prop.type === "array" || Array.isArray(prop.allOf))
        ? schemaFields(
            isObj(raw) ? raw : prop,
            resolve,
            prop.type === "array" ? `${name}[]` : name,
            depth + 1,
            seen,
          )
        : []
    return [line, ...nested.filter((n) => n.text.split(" ")[0] !== name)]
  })
}

function jsonContent(content: unknown): { type: string; schema: Json } | null {
  if (!isObj(content)) return null
  const type =
    Object.keys(content).find((t) => /json/i.test(t)) ??
    Object.keys(content).find((t) => /form/i.test(t)) ??
    Object.keys(content)[0]
  if (!type) return null
  const media = content[type]
  return { type, schema: isObj(media) && isObj(media.schema) ? media.schema : {} }
}

function securityText(doc: Json, op: Json): string | null {
  const reqs = Array.isArray(op.security)
    ? op.security
    : Array.isArray(doc.security)
      ? doc.security
      : []
  const names = reqs.flatMap((r) => (isObj(r) ? Object.keys(r) : []))
  if (names.length === 0) return null
  const schemes =
    isObj(doc.components) && isObj(doc.components.securitySchemes)
      ? doc.components.securitySchemes
      : {}
  return [...new Set(names)]
    .map((n) => {
      const s = isObj(schemes[n]) ? schemes[n] : {}
      const how =
        s.type === "http"
          ? `http ${str(s.scheme)}`
          : s.type === "apiKey"
            ? `api key in ${str(s.in)} "${str(s.name)}"`
            : str(s.type)
      return how ? `${n} (${how})` : n
    })
    .join(", ")
}

function baseUrlOf(doc: Json): string {
  const server = Array.isArray(doc.servers) && isObj(doc.servers[0]) ? doc.servers[0] : null
  if (!server) return ""
  const vars = isObj(server.variables) ? server.variables : {}
  return str(server.url)
    .replace(/\{(\w+)\}/g, (all, v: string) => {
      const d = isObj(vars[v]) ? vars[v].default : undefined
      return d !== undefined ? String(d) : all
    })
    .replace(/\/+$/, "")
}

/** Reads an OpenAPI 3.x document (JSON or YAML) into operations, in code. */
export function parseOpenApi(text: string): ParseResult {
  if (text.trim() === "") return { ok: false, error: "empty" }
  let doc: unknown
  try {
    doc = parseYaml(text, { maxAliasCount: 1000 })
  } catch (e) {
    return {
      ok: false,
      error: "invalid",
      detail: e instanceof Error ? clip(e.message.split("\n")[0]!, 200) : undefined,
    }
  }
  if (!isObj(doc)) return { ok: false, error: "notOpenApi" }
  if (doc.swagger) return { ok: false, error: "swagger2" }
  if (!str(doc.openapi).startsWith("3") || !isObj(doc.paths))
    return { ok: false, error: "notOpenApi" }
  const resolve = makeResolver(doc)
  const operations: ApiOperation[] = []
  for (const [path, rawItem] of Object.entries(doc.paths)) {
    const item = resolve(rawItem)
    const shared = Array.isArray(item.parameters) ? item.parameters : []
    for (const lower of HTTP_METHODS.map((m) => m.toLowerCase())) {
      if (!isObj(item[lower])) continue
      const op = item[lower]
      const method = lower.toUpperCase() as HttpMethod
      const params = new Map<string, Json>()
      for (const p of [...shared, ...(Array.isArray(op.parameters) ? op.parameters : [])]) {
        const r = resolve(p)
        if (str(r.name)) params.set(`${str(r.in)}:${str(r.name)}`, r)
      }
      const lines: string[] = []
      const bva: string[] = []
      for (const where of ["path", "query", "header", "cookie"]) {
        const list = [...params.values()].filter((p) => p.in === where)
        if (list.length === 0) continue
        const fields = list.map((p) =>
          describeSchema(str(p.name), resolve(p.schema), p.required === true || where === "path"),
        )
        lines.push(
          `${where[0]!.toUpperCase()}${where.slice(1)} parameters: ${fields.map((f) => f.text).join("; ")}`,
        )
        bva.push(...fields.flatMap((f) => (f.bva ? [f.bva] : [])))
      }
      const body = isObj(op.requestBody) ? resolve(op.requestBody) : null
      const bodyContent = body ? jsonContent(body.content) : null
      if (bodyContent) {
        const fields = schemaFields(bodyContent.schema, resolve)
        lines.push(
          `Body (${bodyContent.type}${body?.required ? ", required" : ""}):`,
          ...fields.slice(0, 40).map((f) => `- ${f.text}`),
        )
        bva.push(...fields.flatMap((f) => (f.bva ? [f.bva] : [])))
      }
      const responses = isObj(op.responses) ? op.responses : {}
      const statuses = Object.keys(responses)
        .filter((s) => /^[1-5]\d\d$/.test(s))
        .map(Number)
      if (Object.keys(responses).length > 0) {
        lines.push(
          `Responses: ${Object.entries(responses)
            .map(([code, r]) => {
              const d = clip(str(resolve(r).description), 60)
              return d ? `${code} ${d}` : code
            })
            .join("; ")}`,
        )
        const success = Object.keys(responses).find((s) => /^2\d\d$/.test(s))
        const content = success ? jsonContent(resolve(responses[success]).content) : null
        if (content) {
          const fields = schemaFields(content.schema, resolve).slice(0, 25)
          if (fields.length > 0)
            lines.push(`Response ${success} fields: ${fields.map((f) => f.text).join("; ")}`)
        }
      }
      const security = securityText(doc, op)
      if (security) lines.push(`Security: ${security}`)
      if (bva.length > 0) lines.push("Boundary values (computed):", ...bva.map((b) => `- ${b}`))
      if (op.deprecated) lines.push("Deprecated: yes")
      const description = clip(str(op.description), 400)
      if (description) lines.unshift(`Description: ${description}`)
      operations.push({
        id: `${method} ${path}`,
        method,
        path,
        summary: clip(str(op.summary) || str(op.operationId), 300),
        details: clip(lines.join("\n"), MAX_API_DETAILS),
        statuses,
        secured: security !== null,
      })
    }
  }
  if (operations.length === 0) return { ok: false, error: "noOperations" }
  const info = isObj(doc.info) ? doc.info : {}
  return {
    ok: true,
    kind: "openapi",
    title: clip(str(info.title), 120),
    baseUrl: baseUrlOf(doc),
    operations,
    masked: 0,
    safeText: text,
  }
}
