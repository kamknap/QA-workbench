import { describe, expect, it } from "vitest"
import { createTranslator } from "./core"
import { en } from "./en"
import { pl } from "./pl"

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
const texts = (v: string | Record<string, string | undefined>) =>
  typeof v === "string" ? [v] : Object.values(v).filter((x): x is string => !!x)

describe("translations", () => {
  it("Polish has every English key and nothing else", () => {
    expect(Object.keys(pl).sort()).toEqual(Object.keys(en).sort())
  })

  it("keeps the same placeholders in every language", () => {
    for (const [key, value] of Object.entries(en)) {
      const want = [...new Set(texts(value).flatMap(placeholders))].sort()
      for (const t of texts(pl[key as keyof typeof pl])) {
        for (const p of placeholders(t)) expect(want, `${key}: {${p}}`).toContain(p)
      }
    }
  })

  it("picks Polish plural forms by count", () => {
    const { tp } = createTranslator(pl, "pl")
    expect(tp("sc.cases", 1)).toBe("1 przypadek")
    expect(tp("sc.cases", 3)).toBe("3 przypadki")
    expect(tp("sc.cases", 5)).toBe("5 przypadków")
    expect(tp("sc.cases", 22)).toBe("22 przypadki")
  })

  it("interpolates parameters", () => {
    const { t } = createTranslator(en, "en")
    expect(t("cov.link", { tc: "TC-001", req: "REQ-1" })).toBe("Link TC-001 to REQ-1")
  })
})
