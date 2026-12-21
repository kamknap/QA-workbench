import { useState } from "react"
import { useI18n } from "@/app/providers/language"
import { Navigate, Outlet, useLocation } from "react-router"
import { ActiveProjectProvider } from "@/app/providers/active-project"
import { useSession } from "@/app/providers/session"
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet"
import { SidebarNav } from "./SidebarNav"
import { TopBar } from "./TopBar"

export function AppLayout() {
  const { session, isLoading } = useSession()
  const location = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const { t } = useI18n()

  if (isLoading) return <div className="min-h-dvh bg-chrome" aria-busy="true" />
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />

  return (
    <ActiveProjectProvider>
      <div className="flex min-h-dvh bg-chrome">
        <aside className="hidden w-61 shrink-0 bg-sidebar md:block">
          <div className="sticky top-0 h-dvh">
            <SidebarNav />
          </div>
        </aside>
        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetContent side="left" className="w-72 bg-sidebar p-0" data-testid="nav-drawer">
            <SheetTitle className="sr-only">{t("nav.drawer")}</SheetTitle>
            <SheetDescription className="sr-only">{t("nav.drawerHint")}</SheetDescription>
            <SidebarNav onNavigate={() => setMenuOpen(false)} />
          </SheetContent>
        </Sheet>
        <div className="flex min-w-0 flex-1 flex-col">
          {/* The workspace sheet: inset from the chrome on wider screens. */}
          <main className="relative flex-1 bg-background md:my-2 md:mr-2 md:rounded-[20px] md:shadow-segment">
            {/* A bar on phones; on wider screens it floats in the corner PageHeader keeps free. */}
            <TopBar onOpenMenu={() => setMenuOpen(true)} />
            <div className="mx-auto w-full max-w-[1400px] px-4 pt-2 pb-8 md:px-9 md:pt-6 md:pb-10">
              <Outlet />
            </div>
          </main>
        </div>
      </div>
    </ActiveProjectProvider>
  )
}
