import { createClient } from "@supabase/supabase-js"
import type { Database } from "@/lib/database.types"

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

/** Missing build variables are a setup error; the app shows it instead of a blank page. */
export const supabaseConfigError =
  !url || !key ? "VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY must be set at build time." : null

export const supabase = createClient<Database>(
  url || "http://127.0.0.1:54321",
  key || "missing-key",
  { auth: { persistSession: true, autoRefreshToken: true } },
)

/** The signed-in user's id, required for Storage paths. */
export async function currentUserId(): Promise<string> {
  const { data, error } = await supabase.auth.getSession()
  const id = data.session?.user.id
  if (error || !id) throw new Error("Not signed in")
  return id
}
