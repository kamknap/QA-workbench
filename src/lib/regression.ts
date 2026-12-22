import type { RegressionResult, Risk } from "@shared/tasks.ts"
import type { Lang } from "@/i18n/core"
import { csvField } from "@/lib/exporters"

const L = {
  en: {
    title: "Regression checklist",
    change: "Change",
    cases: "Test cases to rerun",
    areas: "Areas to retest",
    untested: "Not covered by test cases",
    linked: "linked requirement",
    risk: { high: "high", medium: "medium", low: "low" },
    story: "Area not covered by test cases: {area}\nWhat to test: {suggestion}",
  },
  pl: {
    title: "Checklista regresji",
    change: "Zmiana",
    cases: "Przypadki do ponownego uruchomienia",
    areas: "Obszary do ponownego sprawdzenia",
    untested: "Bez pokrycia przypadkami testowymi",
    linked: "powiązane wymaganie",
    risk: { high: "wysokie", medium: "średnie", low: "niskie" },
    story: "Obszar bez przypadków testowych: {area}\nCo przetestować: {suggestion}",
  },
} as const

export const RISKS: Risk[] = ["high", "medium", "low"]

/** Markdown checklist of the run; titles come from the library by key. */
export function regressionChecklist(
  result: RegressionResult,
  titles: Map<string, string>,
  change: string,
  lang: Lang = "en",
): string {
  const l = L[lang]
  const firstLine = change.trim().split("\n")[0]!.slice(0, 200)
  const out = [`# ${l.title}`, "", `${l.change}: ${firstLine}`, "", `## ${l.cases}`, ""]
  for (const s of result.selected) {
    const title = titles.get(s.testCaseKey)
    out.push(
      `- [ ] ${s.testCaseKey}${title ? ` ${title}` : ""} (${l.risk[s.risk]}${s.linked ? `, ${l.linked}` : ""}): ${s.rationale}`,
    )
  }
  if (result.areas.length > 0) {
    out.push("", `## ${l.areas}`, "")
    for (const a of result.areas) out.push(`- ${a.area} (${l.risk[a.risk]}): ${a.rationale}`)
  }
  if (result.untestedAreas.length > 0) {
    out.push("", `## ${l.untested}`, "")
    for (const u of result.untestedAreas) out.push(`- ${u.area}: ${u.suggestion}`)
  }
  return out.join("\n") + "\n"
}

/** CSV of the selected cases: key, title, risk, linked, rationale (BOM, CRLF). */
export function regressionCsv(result: RegressionResult, titles: Map<string, string>): string {
  const rows = [
    ["key", "title", "risk", "linked_requirement", "rationale"],
    ...result.selected.map((s) => [
      s.testCaseKey,
      titles.get(s.testCaseKey) ?? "",
      s.risk,
      s.linked ? "yes" : "no",
      s.rationale,
    ]),
  ]
  return "\uFEFF" + rows.map((r) => r.map(csvField).join(",")).join("\r\n") + "\r\n"
}

/** Text for the Scenario Generator from an untested area. */
export const untestedStory = (u: { area: string; suggestion: string }, lang: Lang = "en") =>
  L[lang].story.replace("{area}", u.area).replace("{suggestion}", u.suggestion)
