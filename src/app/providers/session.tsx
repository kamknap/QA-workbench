import type { Session as SupabaseSession } from "@supabase/supabase-js"
import { useQueryClient } from "@tanstack/react-query"
import { createContext, useContext, useEffect, useState, type ReactNode } from "react"
import { supabase } from "@/lib/supabase"

/** Supabase Auth session (email + password, SPEC 4.1). */
interface Session {
  userId: string
  email: string
  accessToken: string
}

interface SessionCtx {
  session: Session | null
  /** True until the stored session has been read on start-up. */
  isLoading: boolean
  signIn: (email: string, password: string) => Promise<{ ok: boolean }>
  signOut: () => Promise<void>
}

const Ctx = createContext<SessionCtx | null>(null)

const toSession = (s: SupabaseSession | null): Session | null =>
  s ? { userId: s.user.id, email: s.user.email ?? "", accessToken: s.access_token } : null

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const qc = useQueryClient()

  useEffect(() => {
    let active = true
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      setSession(toSession(data.session))
      setIsLoading(false)
    })
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(toSession(s))
      setIsLoading(false)
      // Cached rows belong to the previous user.
      if (event === "SIGNED_OUT") qc.clear()
    })
    return () => {
      active = false
      data.subscription.unsubscribe()
    }
  }, [qc])

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    return { ok: !error }
  }
  const signOut = async () => {
    await supabase.auth.signOut()
    qc.clear()
  }

  return <Ctx.Provider value={{ session, isLoading, signIn, signOut }}>{children}</Ctx.Provider>
}

export function useSession() {
  const v = useContext(Ctx)
  if (!v) throw new Error("useSession must be used inside SessionProvider")
  return v
}
