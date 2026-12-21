import { describe, expect, it } from "vitest"
import { freshSuggestions, normalizeTitle } from "./suggestions"

const s = (title: string) => ({ title, body: "As a user…" })

describe("normalizeTitle", () => {
  it("ignores case, punctuation and extra spaces", () => {
    expect(normalizeTitle("  Reset a  forgotten password! ")).toBe("reset a forgotten password")
    expect(normalizeTitle("Zastosowanie kodu: RABAT")).toBe("zastosowanie kodu rabat")
  })
})

describe("freshSuggestions", () => {
  it("drops titles that are already known", () => {
    const out = freshSuggestions([s("Search products"), s("Reset password")], ["reset password."])
    expect(out.map((x) => x.title)).toEqual(["Search products"])
  })

  it("drops duplicates inside the batch and keeps the order", () => {
    const out = freshSuggestions([s("B"), s("A"), s("b!")], [])
    expect(out.map((x) => x.title)).toEqual(["B", "A"])
  })

  it("returns nothing when every suggestion is known", () => {
    expect(freshSuggestions([s("A")], ["a"])).toEqual([])
  })
})
