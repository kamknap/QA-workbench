import {
  Bug,
  ClipboardList,
  Code2,
  FileSearch,
  FolderKanban,
  Grid3x3,
  ListChecks,
  ListTodo,
  type LucideIcon,
  Database,
  Settings,
  Stethoscope,
  Target,
  TestTubes,
  Webhook,
} from "lucide-react"

export type NavLabelKey =
  | "nav.project"
  | "nav.bugReport"
  | "nav.bugs"
  | "nav.requirements"
  | "nav.scenarios"
  | "nav.testCases"
  | "nav.coverage"
  | "nav.review"
  | "nav.code"
  | "nav.debug"
  | "nav.api"
  | "nav.testData"
  | "nav.regression"
  | "nav.settings"

export interface NavItem {
  labelKey: NavLabelKey
  to: string
  icon: LucideIcon
  /** Stage in which the module is built; items above the prototype scope are disabled. */
  stage?: number
  disabled?: boolean
  testId: string
}

export const projectNavItem = (projectId: string | undefined): NavItem => ({
  labelKey: "nav.project",
  to: projectId ? `/projects/${projectId}` : "/projects",
  icon: FolderKanban,
  testId: "nav-project",
})

export const moduleNav: NavItem[] = [
  { labelKey: "nav.bugReport", to: "/bug-report", icon: Bug, testId: "nav-bug-report" },
  { labelKey: "nav.bugs", to: "/bugs", icon: ListTodo, testId: "nav-bugs" },
  {
    labelKey: "nav.requirements",
    to: "/requirements",
    icon: ClipboardList,
    testId: "nav-requirements",
  },
  // Stage 2 screens exist as prototypes but stay disabled until test_cases is in the database.
  {
    labelKey: "nav.scenarios",
    to: "/scenarios",
    icon: ListChecks,
    stage: 2,
    disabled: true,
    testId: "nav-scenarios",
  },
  {
    labelKey: "nav.testCases",
    to: "/test-cases",
    icon: TestTubes,
    stage: 2,
    disabled: true,
    testId: "nav-test-cases",
  },
  {
    labelKey: "nav.coverage",
    to: "/coverage",
    icon: Grid3x3,
    stage: 2,
    disabled: true,
    testId: "nav-coverage",
  },
  {
    labelKey: "nav.review",
    to: "/review",
    icon: FileSearch,
    stage: 3,
    disabled: true,
    testId: "nav-review",
  },
  { labelKey: "nav.code", to: "/code", icon: Code2, stage: 4, disabled: true, testId: "nav-code" },
  {
    labelKey: "nav.debug",
    to: "/debug",
    icon: Stethoscope,
    stage: 4,
    disabled: true,
    testId: "nav-debug",
  },
  { labelKey: "nav.api", to: "/api", icon: Webhook, stage: 5, disabled: true, testId: "nav-api" },
  {
    labelKey: "nav.testData",
    to: "/test-data",
    icon: Database,
    stage: 5,
    disabled: true,
    testId: "nav-test-data",
  },
  {
    labelKey: "nav.regression",
    to: "/regression",
    icon: Target,
    stage: 5,
    disabled: true,
    testId: "nav-regression",
  },
]

export const settingsNavItem: NavItem = {
  labelKey: "nav.settings",
  to: "/settings",
  icon: Settings,
  testId: "nav-settings",
}

export const placeholderModules = moduleNav.filter((m) => m.disabled)
