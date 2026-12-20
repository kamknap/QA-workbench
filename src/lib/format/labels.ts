import type { Lang } from "@/i18n/core"
import type { Priority, Severity, Technique, TestType } from "@/lib/schemas"

/**
 * Headings used in exported text. Exports follow the AI output language,
 * because the exported content (titles, steps) is written in that language.
 */
const en = {
  stepsToReproduce: "Steps to reproduce",
  expectedResult: "Expected result",
  actualResult: "Actual result",
  expected: "Expected",
  actual: "Actual",
  environment: "Environment",
  severity: "Severity",
  priority: "Priority",
  type: "Type",
  technique: "Technique",
  requirements: "Requirements",
  preconditions: "Preconditions",
  action: "Action",
  data: "Data",
  severities: { critical: "Critical", major: "Major", minor: "Minor", trivial: "Trivial" },
  priorities: {
    highest: "Highest",
    high: "High",
    medium: "Medium",
    low: "Low",
    lowest: "Lowest",
  },
  types: { positive: "Positive", negative: "Negative", boundary: "Boundary" },
  techniques: {
    equivalence_partitioning: "Equivalence partitioning",
    boundary_value_analysis: "Boundary value analysis",
    decision_table: "Decision table",
    state_transition: "State transition",
    error_guessing: "Error guessing",
    other: "Other",
  },
} satisfies ExportLabels

const pl: ExportLabels = {
  stepsToReproduce: "Kroki do odtworzenia",
  expectedResult: "Oczekiwany rezultat",
  actualResult: "Rzeczywisty rezultat",
  expected: "Oczekiwany",
  actual: "Rzeczywisty",
  environment: "Środowisko",
  severity: "Ważność",
  priority: "Priorytet",
  type: "Typ",
  technique: "Technika",
  requirements: "Wymagania",
  preconditions: "Warunki wstępne",
  action: "Akcja",
  data: "Dane",
  severities: { critical: "Krytyczny", major: "Poważny", minor: "Drobny", trivial: "Kosmetyczny" },
  priorities: {
    highest: "Najwyższy",
    high: "Wysoki",
    medium: "Średni",
    low: "Niski",
    lowest: "Najniższy",
  },
  types: { positive: "Pozytywny", negative: "Negatywny", boundary: "Brzegowy" },
  techniques: {
    equivalence_partitioning: "Podział na klasy równoważności",
    boundary_value_analysis: "Analiza wartości brzegowych",
    decision_table: "Tablica decyzyjna",
    state_transition: "Przejścia między stanami",
    error_guessing: "Zgadywanie błędów",
    other: "Inna",
  },
}

interface ExportLabels {
  stepsToReproduce: string
  expectedResult: string
  actualResult: string
  expected: string
  actual: string
  environment: string
  severity: string
  priority: string
  type: string
  technique: string
  requirements: string
  preconditions: string
  action: string
  data: string
  severities: Record<Severity, string>
  priorities: Record<Priority, string>
  types: Record<TestType, string>
  techniques: Record<Technique, string>
}

export const exportLabels = (lang: Lang): ExportLabels => (lang === "pl" ? pl : en)
