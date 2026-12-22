/**
 * Edge Function `llm`: the only place that talks to Gemini (CLAUDE.md).
 * Secrets: GEMINI_API_KEY, GEMINI_MODEL, ALLOWED_EMAILS; optional GEMINI_FALLBACK_MODEL
 * (used when GEMINI_MODEL stays overloaded or rate limited) and LLM_MOCK=true.
 */
import { createSupabaseContext } from "@supabase/server"
import { GeminiProvider, type LLMProvider } from "./provider.ts"
import { MockProvider } from "./mock-provider.ts"
import { type Deps, handle, type ProjectRow, type UserDb } from "./handler.ts"
import type { SelectedTestCase } from "./tasks/types.ts"

const BUCKET = "screenshots"

function makeProvider(): LLMProvider | null {
  if (Deno.env.get("LLM_MOCK") === "true") return new MockProvider()
  const key = Deno.env.get("GEMINI_API_KEY")
  const model = Deno.env.get("GEMINI_MODEL")
  return key && model ? new GeminiProvider(key, model) : null
}

function makeFallbackProvider(): LLMProvider | null {
  if (Deno.env.get("LLM_MOCK") === "true") return null
  const key = Deno.env.get("GEMINI_API_KEY")
  const model = Deno.env.get("GEMINI_FALLBACK_MODEL")
  return key && model ? new GeminiProvider(key, model) : null
}

const deps: Deps = {
  provider: makeProvider(),
  fallbackProvider: makeFallbackProvider(),
  breaker: { until: 0 },
  allowedEmails: (Deno.env.get("ALLOWED_EMAILS") ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean),
  now: () => Date.now(),
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),

  async authenticate(req) {
    const { data: ctx, error } = await createSupabaseContext(req, { auth: "user" })
    if (error || !ctx.userClaims) return null
    const sb = ctx.supabase
    const db: UserDb = {
      async getProject(id) {
        const { data } = await sb
          .from("projects")
          .select("id, name, description, platform, glossary, roles, is_confidential")
          .eq("id", id)
          .maybeSingle()
        return (data as ProjectRow | null) ?? null
      },
      async assetPaths(projectId, ids) {
        const { data, error } = await sb
          .from("project_assets")
          .select("storage_path")
          .eq("project_id", projectId)
          .in("id", ids)
        if (error) throw error
        return (data ?? []).map((r: { storage_path: string }) => r.storage_path)
      },
      async requirementTitles(projectId) {
        const { data, error } = await sb
          .from("requirements")
          .select("title")
          .eq("project_id", projectId)
          .order("created_at")
          .limit(200)
        if (error) throw error
        return (data ?? []).map((r: { title: string }) => r.title)
      },
      async requirementsByIds(projectId, ids) {
        const { data, error } = await sb
          .from("requirements")
          .select("key, title, body")
          .eq("project_id", projectId)
          .in("id", ids)
        if (error) throw error
        return (data ?? []) as { key: string; title: string; body: string }[]
      },
      async testCasesByIds(projectId, ids) {
        const { data, error } = await sb
          .from("test_cases")
          .select("key, title, preconditions, steps")
          .eq("project_id", projectId)
          .in("id", ids)
        if (error) throw error
        return (data ?? []) as SelectedTestCase[]
      },
      async testCaseLibrary(projectId, limit) {
        const { data, error } = await sb
          .from("test_cases")
          .select("key, title, type, priority, tags, requirement_test_links(requirements(key))")
          .eq("project_id", projectId)
          .order("created_at", { ascending: false })
          .limit(limit)
        if (error) throw error
        type Row = {
          key: string
          title: string
          type: string
          priority: string
          tags: string[]
          requirement_test_links: { requirements: { key: string } | null }[] | null
        }
        return ((data ?? []) as unknown as Row[]).map((r) => ({
          key: r.key,
          title: r.title,
          type: r.type,
          priority: r.priority,
          tags: r.tags ?? [],
          requirementKeys: (r.requirement_test_links ?? []).flatMap((l) =>
            l.requirements ? [l.requirements.key] : []
          ),
        }))
      },
      async downloadImage(path) {
        const { data, error } = await sb.storage.from(BUCKET).download(path)
        if (error || !data) throw error ?? new Error(`cannot download ${path}`)
        return {
          mimeType: data.type || "image/png",
          bytes: new Uint8Array(await data.arrayBuffer()),
        }
      },
      async countCalls(sinceIso) {
        const { count, error } = await sb
          .from("llm_usage")
          .select("id", { count: "exact", head: true })
          .gte("created_at", sinceIso)
        if (error) throw error
        return count ?? 0
      },
      async recordUsage(row) {
        const { error } = await sb.from("llm_usage").insert(row)
        if (error) throw error
      },
    }
    return { user: { id: ctx.userClaims.id, email: ctx.userClaims.email ?? "" }, db }
  },
}

Deno.serve((req) => handle(req, deps))
