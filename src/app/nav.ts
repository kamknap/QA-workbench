import {
  Bug,
  ClipboardList,
  Code2,
  FileSearch,
  FolderKanban,
  Grid3x3,
  ListChecks,
  type LucideIcon,
  Database,
  Settings,
  Stethoscope,
  Target,
  TestTubes,
  Webhook,
} from "lucide-react"

export interface NavItem {
  label: string
  to: string
  icon: LucideIcon
  /** Stage in which the module is built; items above the prototype scope are disabled. */
  stage?: number
  disabled?: boolean
  testId: string
}

export const projectNavItem = (projectId: string | undefined): NavItem => ({
  label: "Project context",
  to: projectId ? `/projects/${projectId}` : "/projects",
  icon: FolderKanban,
  testId: "nav-project",
})

export const moduleNav: NavItem[] = [
  { label: "Bug Report", to: "/bug-report", icon: Bug, testId: "nav-bug-report" },
  { label: "Requirements", to: "/requirements", icon: ClipboardList, testId: "nav-requirements" },
  { label: "Scenarios", to: "/scenarios", icon: ListChecks, testId: "nav-scenarios" },
  { label: "Test cases", to: "/test-cases", icon: TestTubes, testId: "nav-test-cases" },
  { label: "Coverage", to: "/coverage", icon: Grid3x3, testId: "nav-coverage" },
  {
    label: "Requirement Review",
    to: "/review",
    icon: FileSearch,
    stage: 3,
    disabled: true,
    testId: "nav-review",
  },
  { label: "Test Code", to: "/code", icon: Code2, stage: 4, disabled: true, testId: "nav-code" },
  {
    label: "Debug",
    to: "/debug",
    icon: Stethoscope,
    stage: 4,
    disabled: true,
    testId: "nav-debug",
  },
  { label: "API", to: "/api", icon: Webhook, stage: 5, disabled: true, testId: "nav-api" },
  {
    label: "Test Data",
    to: "/test-data",
    icon: Database,
    stage: 5,
    disabled: true,
    testId: "nav-test-data",
  },
  {
    label: "Regression",
    to: "/regression",
    icon: Target,
    stage: 5,
    disabled: true,
    testId: "nav-regression",
  },
]

export const settingsNavItem: NavItem = {
  label: "Settings",
  to: "/settings",
  icon: Settings,
  testId: "nav-settings",
}

export const placeholderModules = moduleNav.filter((m) => m.disabled)
