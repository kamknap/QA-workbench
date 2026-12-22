/**
 * Secret values never leave the browser (owner's choice in the Stage 5 plan):
 * auth headers, cookies, API keys and tokens become {{placeholders}} before
 * anything is sent to the model or saved.
 */

const PLACEHOLDER_RE = /\{\{\w+\}\}/
const SCHEME_PLACEHOLDER: Record<string, string> = {
  bearer: "Bearer {{token}}",
  basic: "Basic {{basicAuth}}",
  token: "Token {{token}}",
  digest: "Digest {{digest}}",
  apikey: "ApiKey {{apiKey}}",
}

const isApiKeyName = (name: string) => /api[-_]?key|apikey/i.test(name)
const SECRET_HEADER_RE =
  /^(x-)?(api[-_]?key|apikey|auth[-_]?token|access[-_]?token|token|secret|session|csrf[-_]?token|x-csrf-token)$/i
const SECRET_QUERY_RE =
  /^(access_?token|token|api_?key|apikey|key|secret|client_?secret|password|sig|signature|auth|session)$/i
const SECRET_FIELD_RE = /pass(word)?$|secret|token|api_?key|apikey|private_?key|credential/i

/** A header's value with any secret replaced, or null when it holds none. */
export function maskHeader(name: string, value: string): string | null {
  if (PLACEHOLDER_RE.test(value) || value.trim() === "") return null
  const lower = name.trim().toLowerCase()
  if (lower === "authorization" || lower === "proxy-authorization") {
    const scheme = /^(\w+)\s+/.exec(value.trim())?.[1]?.toLowerCase()
    return (scheme && SCHEME_PLACEHOLDER[scheme]) || "{{authorization}}"
  }
  if (lower === "cookie") return "{{cookie}}"
  if (SECRET_HEADER_RE.test(lower)) return isApiKeyName(lower) ? "{{apiKey}}" : "{{token}}"
  return null
}

/** A query parameter's value with a secret replaced, or null when it holds none. */
export function maskQuery(name: string, value: string): string | null {
  if (PLACEHOLDER_RE.test(value) || value === "") return null
  if (!SECRET_QUERY_RE.test(name)) return null
  return isApiKeyName(name) || name.toLowerCase() === "key" ? "{{apiKey}}" : "{{token}}"
}

/** camelCase placeholder name for a body field: "client_secret" → "clientSecret". */
export const placeholderName = (key: string) =>
  key
    .replace(/[^A-Za-z0-9]+(.)?/g, (_, c: string | undefined) => (c ? c.toUpperCase() : ""))
    .replace(/^[A-Z]/, (c) => c.toLowerCase()) || "secret"

/** A JSON (or form-encoded) body with secret fields replaced; `masked` counts them. */
export function maskBody(body: string): { body: string; masked: number } {
  if (body.trim() === "") return { body, masked: 0 }
  let masked = 0
  try {
    const walk = (v: unknown): unknown => {
      if (Array.isArray(v)) return v.map(walk)
      if (v && typeof v === "object") {
        return Object.fromEntries(
          Object.entries(v).map(([k, x]) => {
            if (
              typeof x === "string" &&
              x !== "" &&
              SECRET_FIELD_RE.test(k) &&
              !PLACEHOLDER_RE.test(x)
            ) {
              masked++
              return [k, `{{${placeholderName(k)}}}`]
            }
            return [k, walk(x)]
          }),
        )
      }
      return v
    }
    const parsed: unknown = JSON.parse(body)
    const out = walk(parsed)
    return { body: masked > 0 ? JSON.stringify(out, null, 2) : body, masked }
  } catch {
    // Form-encoded: key=value&key=value.
    const out = body.replace(/(^|&)([^=&]+)=([^&]*)/g, (all, sep: string, k: string, v: string) => {
      if (v === "" || !SECRET_FIELD_RE.test(decodeURIComponent(k)) || PLACEHOLDER_RE.test(v)) {
        return all
      }
      masked++
      return `${sep}${k}={{${placeholderName(decodeURIComponent(k))}}}`
    })
    return { body: out, masked }
  }
}

/** Every {{name}} in the texts, in first-seen order. */
export function placeholdersIn(texts: string[]): string[] {
  const names = new Set<string>()
  for (const t of texts) for (const m of t.matchAll(/\{\{(\w+)\}\}/g)) names.add(m[1]!)
  return [...names]
}
