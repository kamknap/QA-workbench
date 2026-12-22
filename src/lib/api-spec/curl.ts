import { HTTP_METHODS, type HttpMethod, MAX_API_DETAILS } from "@shared/tasks.ts"
import { maskBody, maskHeader, maskQuery } from "./secrets"
import type { ApiOperation, NameValue, ParseResult } from "./types"

/** A token, or NEWLINE between commands. */
const NEWLINE = Symbol("newline")
type Token = string | typeof NEWLINE

/** Shell-like split: quotes, backslash escapes and line continuations (\ and ^). */
export function tokenize(text: string): Token[] {
  const tokens: Token[] = []
  let cur = ""
  let has = false
  const push = () => {
    if (has) tokens.push(cur)
    cur = ""
    has = false
  }
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!
    if (c === "\\" || (c === "^" && /^\^\r?\n/.test(text.slice(i)))) {
      const next = text[i + 1]
      if (next === "\n" || (next === "\r" && text[i + 2] === "\n")) {
        i += next === "\r" ? 2 : 1
        continue
      }
      if (c === "\\" && next !== undefined) {
        cur += next
        has = true
        i++
        continue
      }
    }
    if (c === "'" || c === '"') {
      const ansi = c === "'" && cur.endsWith("$") && has
      if (ansi) cur = cur.slice(0, -1)
      has = true
      for (i++; i < text.length && text[i] !== c; i++) {
        if (text[i] === "\\" && (c === '"' || ansi) && i + 1 < text.length) {
          const n = text[++i]!
          cur += ansi ? (({ n: "\n", t: "\t", r: "\r" } as Record<string, string>)[n] ?? n) : n
        } else {
          cur += text[i]
        }
      }
      continue
    }
    if (c === "\n") {
      push()
      tokens.push(NEWLINE)
      continue
    }
    if (/\s/.test(c)) {
      push()
      continue
    }
    cur += c
    has = true
  }
  push()
  return tokens
}

/** Flags that take a value, so the next token is not the URL. */
const VALUE_FLAGS = new Set([
  "-o",
  "--output",
  "-w",
  "--write-out",
  "-A",
  "--user-agent",
  "-e",
  "--referer",
  "-m",
  "--max-time",
  "--connect-timeout",
  "-x",
  "--proxy",
  "--cacert",
  "--cert",
  "--key",
  "-E",
  "-T",
  "--upload-file",
  "-F",
  "--form",
  "--retry",
  "-c",
  "--cookie-jar",
  "--resolve",
  "-r",
  "--range",
  "--limit-rate",
  "--max-redirs",
])

interface CurlRequest {
  /** Credentials read from -u or the URL, to remove from the saved text. */
  secrets: string[]
  method: HttpMethod
  url: URL
  headers: NameValue[]
  body: string
}

function readCommand(args: string[]): CurlRequest | null {
  let method: string | null = null
  let url = ""
  let get = false
  const headers: NameValue[] = []
  const data: string[] = []
  const secrets: string[] = []
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!
    const value = () => args[++i] ?? ""
    const [flag, inline] =
      a.startsWith("--") && a.includes("=")
        ? [a.slice(0, a.indexOf("=")), a.slice(a.indexOf("=") + 1)]
        : [a, null]
    const val = () => inline ?? value()
    if (flag === "-X" || flag === "--request") method = val().toUpperCase()
    else if (/^-X[A-Z]+$/.test(a)) method = a.slice(2)
    else if (flag === "-H" || flag === "--header") {
      const h = val()
      const at = h.indexOf(":")
      if (at > 0) headers.push({ name: h.slice(0, at).trim(), value: h.slice(at + 1).trim() })
    } else if (
      ["-d", "--data", "--data-raw", "--data-binary", "--data-ascii", "--data-urlencode"].includes(
        flag,
      )
    ) {
      data.push(val())
    } else if (flag === "--json") {
      data.push(val())
      headers.push({ name: "Content-Type", value: "application/json" })
      headers.push({ name: "Accept", value: "application/json" })
    } else if (flag === "-u" || flag === "--user") {
      secrets.push(val())
      headers.push({ name: "Authorization", value: "Basic {{basicAuth}}" })
    } else if (flag === "-b" || flag === "--cookie") {
      headers.push({ name: "Cookie", value: val() })
    } else if (flag === "-G" || flag === "--get") get = true
    else if (flag === "-I" || flag === "--head") method = "HEAD"
    else if (flag === "--url") url = val()
    else if (VALUE_FLAGS.has(flag)) {
      if (inline === null) i++
    } else if (!a.startsWith("-") && !url) url = a
  }
  if (!url) return null
  let parsed: URL
  try {
    parsed = new URL(/^https?:\/\//i.test(url) ? url : `http://${url}`)
  } catch {
    return null
  }
  let body = data.join("&")
  if (get && body) {
    for (const [k, v] of new URLSearchParams(body)) parsed.searchParams.append(k, v)
    body = ""
  }
  const m = (method ?? (body ? "POST" : "GET")) as HttpMethod
  if (!(HTTP_METHODS as readonly string[]).includes(m)) return null
  if (parsed.username || parsed.password) {
    secrets.push(`${decodeURIComponent(parsed.username)}:${decodeURIComponent(parsed.password)}`)
    parsed.username = ""
    parsed.password = ""
    if (!headers.some((h) => h.name.toLowerCase() === "authorization")) {
      headers.push({ name: "Authorization", value: "Basic {{basicAuth}}" })
    }
  }
  return { secrets, method: m, url: parsed, headers, body }
}

function jsonFields(body: string): string[] {
  try {
    const v: unknown = JSON.parse(body)
    const walk = (x: unknown, prefix: string, depth: number): string[] => {
      if (Array.isArray(x))
        return depth < 3 && x.length > 0
          ? walk(x[0], `${prefix}[]`, depth + 1)
          : [`${prefix} (array)`]
      if (x && typeof x === "object") {
        return Object.entries(x).flatMap(([k, y]) => {
          const name = prefix ? `${prefix}.${k}` : k
          return y && typeof y === "object" && depth < 2
            ? walk(y, name, depth + 1)
            : [`${name} (${y === null ? "null" : typeof y})`]
        })
      }
      return prefix ? [`${prefix} (${typeof x})`] : []
    }
    return walk(v, "", 0)
  } catch {
    return []
  }
}

const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s)

/** Reads one or more curl commands into operations; secrets are replaced in code. */
export function parseCurl(text: string): ParseResult {
  if (text.trim() === "") return { ok: false, error: "empty" }
  const tokens = tokenize(text)
  const commands: string[][] = []
  let cur: string[] | null = null
  for (const t of tokens) {
    if (t === NEWLINE) continue
    if (t === "curl" || t.endsWith("/curl") || t === "curl.exe") {
      cur = []
      commands.push(cur)
    } else cur?.push(t)
  }
  const requests = commands.map(readCommand).filter((r): r is CurlRequest => r !== null)
  if (requests.length === 0)
    return { ok: false, error: commands.length > 0 ? "invalid" : "noOperations" }

  let masked = 0
  const secrets = new Set<string>()
  const operations = new Map<string, ApiOperation>()
  const origins = new Set(requests.map((r) => r.url.origin))
  for (const r of requests) {
    for (const s of r.secrets) secrets.add(s)
    const headers = r.headers.map((h) => {
      const m = maskHeader(h.name, h.value)
      if (m === null) return h
      masked++
      secrets.add(h.value.replace(/^\w+\s+/, ""))
      secrets.add(h.value)
      return { name: h.name, value: m }
    })
    const query: NameValue[] = [...r.url.searchParams].map(([name, value]) => {
      const m = maskQuery(name, value)
      if (m === null) return { name, value }
      masked++
      secrets.add(value)
      return { name, value: m }
    })
    const mb = maskBody(r.body)
    masked += mb.masked
    if (mb.masked > 0) {
      for (const m of r.body.matchAll(/"(?:[^"\\]|\\.)*"\s*:\s*"((?:[^"\\]|\\.)*)"/g)) {
        if (!mb.body.includes(`"${m[1]}"`)) secrets.add(m[1]!)
      }
      for (const m of r.body.matchAll(/(?:^|&)[^=&]+=([^&]+)/g)) {
        if (!mb.body.includes(m[1]!)) secrets.add(m[1]!)
      }
    }
    const path = decodeURI(r.url.pathname) || "/"
    const id = `${r.method} ${path}`
    if (operations.has(id)) continue
    const fields = jsonFields(mb.body)
    const lines = [
      "Example request (from curl):",
      query.length > 0 && `Query: ${query.map((q) => `${q.name}=${q.value}`).join("&")}`,
      headers.length > 0 && `Headers: ${headers.map((h) => `${h.name}: ${h.value}`).join("; ")}`,
      mb.body && `Body: ${clip(mb.body, 3000)}`,
      fields.length > 0 && `Body fields: ${fields.slice(0, 40).join("; ")}`,
    ].filter(Boolean)
    operations.set(id, {
      id,
      method: r.method,
      path,
      summary: "",
      details: clip(lines.join("\n"), MAX_API_DETAILS),
      statuses: [],
      secured:
        headers.some((h) => /\{\{\w+\}\}/.test(h.value)) ||
        query.some((q) => /\{\{\w+\}\}/.test(q.value)),
    })
  }
  let safeText = text
  for (const s of [...secrets].filter((s) => s.length >= 3).sort((a, b) => b.length - a.length)) {
    safeText = safeText.split(s).join("{{secret}}")
  }
  return {
    ok: true,
    kind: "curl",
    title: "",
    baseUrl: origins.size === 1 ? [...origins][0]! : "",
    operations: [...operations.values()],
    masked,
    safeText,
  }
}
