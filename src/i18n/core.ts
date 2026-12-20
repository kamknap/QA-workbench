/**
 * Minimal typed i18n with flat keys. `en` is the source of truth; `pl` must
 * define every key (enforced by the `Messages` type). Plural entries use
 * Intl.PluralRules categories (Polish needs one / few / many).
 */
export type Lang = "en" | "pl"

export type PluralForms = { one: string; other: string; few?: string; many?: string }
export type Params = Record<string, string | number>

type StringKeys<M> = { [K in keyof M]: M[K] extends string ? K : never }[keyof M]
type PluralKeys<M> = { [K in keyof M]: M[K] extends PluralForms ? K : never }[keyof M]

function interpolate(s: string, params?: Params): string {
  if (!params) return s
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m))
}

export function createTranslator<M extends Record<string, string | PluralForms>>(
  dict: M,
  lang: Lang,
) {
  const rules = new Intl.PluralRules(lang)
  const t = (key: StringKeys<M>, params?: Params): string => {
    const v = dict[key]
    return typeof v === "string" ? interpolate(v, params) : String(key)
  }
  /** Plural form for `count`; `{count}` is available in the text. */
  const tp = (key: PluralKeys<M>, count: number, params?: Params): string => {
    const forms = dict[key] as PluralForms | undefined
    if (!forms) return String(key)
    const cat = rules.select(count) as keyof PluralForms
    return interpolate(forms[cat] ?? forms.other, { count, ...params })
  }
  return { t, tp }
}

/** Same keys as `en`, each with a string or plural forms. */
export type Messages<E> = { [K in keyof E]: E[K] extends string ? string : PluralForms }
