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
        <aside className="hidden w-64 shrink-0 bg-sidebar md:block">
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
          <TopBar onOpenMenu={() => setMenuOpen(true)} />
          {/* The workspace sheet: inset from the chrome on wider screens. */}
          <main className="flex-1 bg-background md:mr-2 md:mb-2 md:rounded-2xl md:border">
            <div className="mx-auto w-full max-w-[1400px] px-3 py-4 md:px-6 md:py-6">
              <Outlet />
            </div>
          </main>
        </div>
      </div>
    </ActiveProjectProvider>
  )
}
