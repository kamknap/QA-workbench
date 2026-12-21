import type { GenerateRequest, GenerateResult, LLMProvider } from "./provider.ts"
import { ProviderError } from "./provider.ts"
import ping from "./fixtures/system.ping.json" with { type: "json" }
import polish from "./fixtures/bug_report.polish.json" with { type: "json" }
import suggest from "./fixtures/requirements.suggest.json" with { type: "json" }

/**
 * Mock mode (LLM_MOCK=true): deterministic fixtures, no quota used. The rest of
 * the pipeline (auth, limits, validation, usage) runs as in production.
 * Test hooks in the user's text: "#fail" returns output that fails validation,
 * "#ratelimit" answers like a Gemini 429.
 * requirements.suggest returns the first 3 pool items whose titles are not in the
 * prompt yet (existing or excluded), or the rewrite fixture for a rewrite.
 */
const fixtures: Record<string, { en: unknown; pl: unknown }> = {
  "system.ping": { en: ping, pl: ping },
  "bug_report.polish": polish,
  "requirements.suggest": suggest,
}

function mockSuggestions(prompt: string, lang: "en" | "pl") {
  const f = suggest[lang]
  if (prompt.includes('<input name="rewrite_title">')) return { suggestions: [f.rewrite] }
  const fresh = f.pool.filter((s) => !prompt.includes(s.title))
  return { suggestions: (fresh.length > 0 ? fresh : f.pool).slice(0, 3) }
}

export class MockProvider implements LLMProvider {
  readonly model = "mock"
  readonly mock = true

  generate(req: GenerateRequest): Promise<GenerateResult> {
    const text = req.parts.map((p) => ("text" in p ? p.text : "")).join("\n")
    if (text.includes("#ratelimit")) {
      return Promise.reject(new ProviderError("mock rate limit", 429, 30))
    }
    const fixture = fixtures[req.meta.task]
    if (!fixture) return Promise.reject(new ProviderError(`no fixture for ${req.meta.task}`, 500))
    const json = text.includes("#fail")
      ? { unexpected: "shape" }
      : req.meta.task === "requirements.suggest"
      ? mockSuggestions(text, req.meta.outputLanguage)
      : structuredClone(fixture[req.meta.outputLanguage])
    const images = req.parts.filter((p) => "image" in p).length
    return Promise.resolve({
      json,
      usage: { inputTokens: 100 + text.length + images * 258, outputTokens: 200 },
    })
  }
}
