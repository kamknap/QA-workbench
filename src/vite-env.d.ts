/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string
  /** Supabase publishable key (sb_publishable_...) or legacy anon key. Public by design. */
  readonly VITE_SUPABASE_ANON_KEY?: string
  /** Optional override of the llm function URL (local development only). */
  readonly VITE_LLM_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
