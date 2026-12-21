import { LogOut, Menu, Monitor, Moon, Settings, Sun, User } from "lucide-react"
import { Link, useNavigate } from "react-router"
import { useActiveProject } from "@/app/providers/active-project"
import { useI18n } from "@/app/providers/language"
import { useSession } from "@/app/providers/session"
import { useTheme, type Theme } from "@/app/providers/theme"
import { ConfidentialBadge } from "@/components/ConfidentialBadge"
import { LanguageToggle } from "@/components/LanguageToggle"
import { PlatformIcon } from "@/components/PlatformIcon"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

export function TopBar({ onOpenMenu }: { onOpenMenu: () => void }) {
  const { project } = useActiveProject()
  const { t } = useI18n()
  const { theme, resolvedTheme, setTheme } = useTheme()
  const dark = resolvedTheme === "dark"
  const { session, signOut } = useSession()
  const navigate = useNavigate()

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-1.5 bg-background/90 px-3 backdrop-blur md:absolute md:top-5 md:right-7 md:h-9 md:bg-transparent md:p-0 md:backdrop-blur-none">
      <Button
        variant="ghost"
        size="icon"
        className="md:hidden"
        onClick={onOpenMenu}
        aria-label={t("top.openNav")}
        data-testid="open-nav"
      >
        <Menu />
      </Button>

      <div className="flex min-w-0 flex-1 items-center gap-2 md:hidden">
        {project && (
          <>
            <PlatformIcon platform={project.platform} />
            <span className="truncate font-medium" data-testid="active-project-name">
              {project.name}
            </span>
            {project.isConfidential && <ConfidentialBadge />}
          </>
        )}
      </div>

      <Button
        variant="ghost"
        size="icon"
        className="text-muted-foreground max-sm:hidden"
        onClick={() => setTheme(dark ? "light" : "dark")}
        aria-label={t(dark ? "top.switchToLight" : "top.switchToDark")}
        data-testid="toggle-theme"
      >
        {dark ? <Sun /> : <Moon />}
      </Button>
      <LanguageToggle />

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("top.userMenu")}
            data-testid="user-menu"
          >
            <span className="flex size-7.5 items-center justify-center rounded-full bg-foreground text-[13px] font-semibold text-background uppercase">
              {session?.email.charAt(0) ?? <User className="size-3.5" />}
            </span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel className="truncate text-xs font-normal text-muted-foreground">
            {session?.email}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-xs">{t("top.theme")}</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={theme} onValueChange={(v) => setTheme(v as Theme)}>
            <DropdownMenuRadioItem value="light" data-testid="theme-light">
              <Sun className="size-3.5" /> {t("theme.light")}
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="dark" data-testid="theme-dark">
              <Moon className="size-3.5" /> {t("theme.dark")}
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="system" data-testid="theme-system">
              <Monitor className="size-3.5" /> {t("theme.system")}
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link to="/settings">
              <Settings /> {t("common.settings")}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              void signOut().then(() => navigate("/login"))
            }}
            data-testid="sign-out"
          >
            <LogOut /> {t("auth.signOut")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  )
}
