import { createBrowserRouter, Navigate } from "react-router"
import { useActiveProject } from "@/app/providers/active-project"
import { NoProjectState } from "@/components/NoProjectState"
import { LoginPage } from "@/features/auth/LoginPage"
import { ComingSoonPage, NotFoundPage } from "@/features/placeholder/ComingSoonPage"
import { AppLayout } from "./layout/AppLayout"
import { placeholderModules } from "./nav"

function ActiveProjectRedirect() {
  const { project, isLoading } = useActiveProject()
  if (isLoading) return null
  return project ? <Navigate to={`/projects/${project.id}`} replace /> : <NoProjectState />
}

export const router = createBrowserRouter([
  { path: "/login", element: <LoginPage /> },
  {
    path: "/",
    element: <AppLayout />,
    children: [
      { index: true, element: <Navigate to="/bug-report" replace /> },
      { path: "projects", element: <ActiveProjectRedirect /> },
      {
        path: "projects/:projectId",
        lazy: async () => ({
          Component: (await import("@/features/project/ProjectContextPage")).ProjectContextPage,
        }),
      },
      {
        path: "bug-report",
        lazy: async () => ({
          Component: (await import("@/features/bug-report/BugReportPage")).BugReportPage,
        }),
      },
      {
        path: "bugs",
        lazy: async () => ({
          Component: (await import("@/features/bugs/BugsPage")).BugsPage,
        }),
      },
      {
        path: "requirements",
        lazy: async () => ({
          Component: (await import("@/features/requirements/RequirementsPage")).RequirementsPage,
        }),
      },
      {
        path: "review",
        lazy: async () => ({
          Component: (await import("@/features/review/ReviewPage")).ReviewPage,
        }),
      },
      {
        path: "code",
        lazy: async () => ({
          Component: (await import("@/features/test-code/TestCodePage")).TestCodePage,
        }),
      },
      {
        path: "debug",
        lazy: async () => ({
          Component: (await import("@/features/debug/DebugPage")).DebugPage,
        }),
      },
      {
        path: "api",
        lazy: async () => ({
          Component: (await import("@/features/api/ApiPage")).ApiPage,
        }),
      },
      {
        path: "test-data",
        lazy: async () => ({
          Component: (await import("@/features/test-data/TestDataPage")).TestDataPage,
        }),
      },
      {
        path: "regression",
        lazy: async () => ({
          Component: (await import("@/features/regression/RegressionPage")).RegressionPage,
        }),
      },
      {
        path: "scenarios",
        lazy: async () => ({
          Component: (await import("@/features/scenarios/ScenariosPage")).ScenariosPage,
        }),
      },
      {
        path: "test-cases",
        lazy: async () => ({
          Component: (await import("@/features/test-cases/TestCasesPage")).TestCasesPage,
        }),
      },
      {
        path: "coverage",
        lazy: async () => ({
          Component: (await import("@/features/coverage/CoveragePage")).CoveragePage,
        }),
      },
      {
        path: "settings",
        lazy: async () => ({
          Component: (await import("@/features/settings/SettingsPage")).SettingsPage,
        }),
      },
      ...placeholderModules.map((item) => ({
        path: item.to.slice(1),
        element: <ComingSoonPage item={item} />,
      })),
      { path: "*", element: <NotFoundPage /> },
    ],
  },
])
