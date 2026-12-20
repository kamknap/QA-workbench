import { createBrowserRouter, Navigate } from "react-router"
import { useActiveProject } from "@/app/providers/active-project"
import { LoginPage } from "@/features/auth/LoginPage"
import { ComingSoonPage, NotFoundPage } from "@/features/placeholder/ComingSoonPage"
import { AppLayout } from "./layout/AppLayout"
import { placeholderModules } from "./nav"

function ActiveProjectRedirect() {
  const { project, isLoading } = useActiveProject()
  if (isLoading) return null
  return <Navigate to={project ? `/projects/${project.id}` : "/settings"} replace />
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
        path: "requirements",
        lazy: async () => ({
          Component: (await import("@/features/requirements/RequirementsPage")).RequirementsPage,
        }),
      },
      {
        path: "test-cases",
        lazy: async () => ({
          Component: (await import("@/features/test-cases/TestCasesPage")).TestCasesPage,
        }),
      },
      {
        path: "scenarios",
        lazy: async () => ({
          Component: (await import("@/features/scenarios/ScenariosPage")).ScenariosPage,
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
