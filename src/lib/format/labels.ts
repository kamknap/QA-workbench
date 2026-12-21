import type { Lang } from "@/i18n/core"
import type { Priority, Severity, Technique, TestStatus, TestType } from "@/lib/schemas"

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
  key: "Key",
  title: "Title",
  status: "Status",
  tags: "Tags",
  step: "Step",
  testCases: "Test cases",
  unlinked: "Test cases without a requirement",
  statuses: { draft: "Draft", approved: "Approved" },
  gherkin: {
    feature: "Feature",
    scenario: "Scenario",
    outline: "Scenario Outline",
    examples: "Examples",
    given: "Given",
    when: "When",
    then: "Then",
    and: "And",
  },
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
  key: "Klucz",
  title: "Tytuł",
  status: "Status",
  tags: "Tagi",
  step: "Krok",
  testCases: "Przypadki testowe",
  unlinked: "Przypadki testowe bez wymagania",
  statuses: { draft: "Szkic", approved: "Zatwierdzony" },
  // Keywords from the official Gherkin dictionary (cucumber/gherkin, gherkin-languages.json, "pl").
  gherkin: {
    feature: "Funkcja",
    scenario: "Scenariusz",
    outline: "Szablon scenariusza",
    examples: "Przykłady",
    given: "Zakładając",
    when: "Kiedy",
    then: "Wtedy",
    and: "Oraz",
  },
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
  key: string
  title: string
  status: string
  tags: string
  step: string
  testCases: string
  unlinked: string
  statuses: Record<TestStatus, string>
  gherkin: Record<
    "feature" | "scenario" | "outline" | "examples" | "given" | "when" | "then" | "and",
    string
  >
  severities: Record<Severity, string>
  priorities: Record<Priority, string>
  types: Record<TestType, string>
  techniques: Record<Technique, string>
}

export const exportLabels = (lang: Lang): ExportLabels => (lang === "pl" ? pl : en)
