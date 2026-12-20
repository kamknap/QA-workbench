import { createContext, useContext, useState, type ReactNode } from "react"

/** Stage 0: a fake session kept in localStorage. Replaced by Supabase Auth in Stage 1. */
const KEY = "qaw.mockSession"

interface Session {
  email: string
}

interface SessionCtx {
  session: Session | null
  signIn: (email: string) => void
  signOut: () => void
}

const Ctx = createContext<SessionCtx | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(() => {
    const email = localStorage.getItem(KEY)
    return email ? { email } : null
  })
  const signIn = (email: string) => {
    localStorage.setItem(KEY, email)
    setSession({ email })
  }
  const signOut = () => {
    localStorage.removeItem(KEY)
    setSession(null)
  }
  return <Ctx.Provider value={{ session, signIn, signOut }}>{children}</Ctx.Provider>
}

export function useSession() {
  const v = useContext(Ctx)
  if (!v) throw new Error("useSession must be used inside SessionProvider")
  return v
}
