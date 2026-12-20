import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import { createTranslator, type Lang } from "@/i18n/core"
import { en } from "@/i18n/en"
import { pl } from "@/i18n/pl"

/**
 * Interface language (top-bar toggle, SPEC 4.3) and AI output language.
 * AI output follows the interface unless overridden in Settings.
 */
export type OutputLanguage = Lang
export type OutputSetting = "ui" | Lang

const UI_KEY = "qaw.uiLanguage"
const OUT_KEY = "qaw.outputLanguage"
const dicts = { en, pl }

interface LanguageCtx {
  lang: Lang
  setLang: (l: Lang) => void
  /** BCP 47 locale for dates and numbers. */
  locale: string
  outputSetting: OutputSetting
  setOutputSetting: (s: OutputSetting) => void
  t: ReturnType<typeof createTranslator<typeof en>>["t"]
  tp: ReturnType<typeof createTranslator<typeof en>>["tp"]
}

const Ctx = createContext<LanguageCtx | null>(null)

const readLang = (): Lang => (localStorage.getItem(UI_KEY) === "pl" ? "pl" : "en")
const readOut = (): OutputSetting => {
  const v = localStorage.getItem(OUT_KEY)
  return v === "en" || v === "pl" ? v : "ui"
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(readLang)
  const [outputSetting, setOutState] = useState<OutputSetting>(readOut)

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  const value = useMemo<LanguageCtx>(() => {
    const { t, tp } = createTranslator(dicts[lang], lang)
    return {
      lang,
      locale: lang === "pl" ? "pl-PL" : "en-GB",
      setLang: (l) => {
        localStorage.setItem(UI_KEY, l)
        setLangState(l)
      },
      outputSetting,
      setOutputSetting: (s) => {
        localStorage.setItem(OUT_KEY, s)
        setOutState(s)
      },
      t,
      tp,
    }
  }, [lang, outputSetting])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

function useLanguageCtx() {
  const v = useContext(Ctx)
  if (!v) throw new Error("Language hooks must be used inside LanguageProvider")
  return v
}

/** Translations for the interface. */
export const useI18n = useLanguageCtx

/** Language sent as `outputLanguage` with AI requests. */
export function useOutputLanguage() {
  const { lang, outputSetting, setOutputSetting } = useLanguageCtx()
  return {
    lang: outputSetting === "ui" ? lang : outputSetting,
    setting: outputSetting,
    setSetting: setOutputSetting,
  }
}
