import { createContext, useContext, useState, type ReactNode } from "react"

/** Output language of AI results (SPEC 4.3). The UI itself stays in English. */
export type OutputLanguage = "en" | "pl"
const KEY = "qaw.outputLanguage"

const Ctx = createContext<{ lang: OutputLanguage; setLang: (l: OutputLanguage) => void } | null>(
  null,
)

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<OutputLanguage>(() =>
    localStorage.getItem(KEY) === "pl" ? "pl" : "en",
  )
  const setLang = (l: OutputLanguage) => {
    localStorage.setItem(KEY, l)
    setLangState(l)
  }
  return <Ctx.Provider value={{ lang, setLang }}>{children}</Ctx.Provider>
}

export function useOutputLanguage() {
  const v = useContext(Ctx)
  if (!v) throw new Error("useOutputLanguage must be used inside LanguageProvider")
  return v
}
