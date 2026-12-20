import { useState } from "react"
import { Navigate, Outlet, useLocation } from "react-router"
import { ActiveProjectProvider } from "@/app/providers/active-project"
import { useSession } from "@/app/providers/session"
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet"
import { SidebarNav } from "./SidebarNav"
import { TopBar } from "./TopBar"

export function AppLayout() {
  const { session } = useSession()
  const location = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)

  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />

  return (
    <ActiveProjectProvider>
      <div className="flex min-h-dvh">
        <aside className="hidden w-64 shrink-0 border-r bg-sidebar md:block">
          <div className="sticky top-0 h-dvh">
            <SidebarNav />
          </div>
        </aside>
        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetContent side="left" className="w-72 bg-sidebar p-0" data-testid="nav-drawer">
            <SheetTitle className="sr-only">Navigation</SheetTitle>
            <SheetDescription className="sr-only">Project switcher and modules</SheetDescription>
            <SidebarNav onNavigate={() => setMenuOpen(false)} />
          </SheetContent>
        </Sheet>
        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar onOpenMenu={() => setMenuOpen(true)} />
          <main className="mx-auto w-full max-w-[1400px] flex-1 px-3 py-4 md:px-6 md:py-6">
            <Outlet />
          </main>
        </div>
      </div>
    </ActiveProjectProvider>
  )
}
