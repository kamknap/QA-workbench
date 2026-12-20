import { LogOut, Menu, Monitor, Moon, Settings, Sun, User } from "lucide-react"
import { Link, useNavigate } from "react-router"
import { useActiveProject } from "@/app/providers/active-project"
import { useOutputLanguage } from "@/app/providers/language"
import { useSession } from "@/app/providers/session"
import { useTheme, type Theme } from "@/app/providers/theme"
import { ConfidentialBadge } from "@/components/ConfidentialBadge"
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
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

export function TopBar({ onOpenMenu }: { onOpenMenu: () => void }) {
  const { project } = useActiveProject()
  const { lang, setLang } = useOutputLanguage()
  const { theme, setTheme } = useTheme()
  const { session, signOut } = useSession()
  const navigate = useNavigate()

  return (
    <header className="sticky top-0 z-20 flex h-12 items-center gap-2 border-b bg-background/85 px-3 backdrop-blur md:px-5">
      <Button
        variant="ghost"
        size="icon"
        className="md:hidden"
        onClick={onOpenMenu}
        aria-label="Open navigation"
        data-testid="open-nav"
      >
        <Menu />
      </Button>

      <div className="flex min-w-0 flex-1 items-center gap-2">
        {project && (
          <>
            <PlatformIcon platform={project.platform} />
            <span className="truncate font-medium" data-testid="active-project-name">
              {project.name}
            </span>
            <span className="hidden text-xs text-muted-foreground capitalize sm:inline">
              · {project.platform}
            </span>
            {project.isConfidential && <ConfidentialBadge />}
          </>
        )}
      </div>

      <Tooltip>
        <TooltipTrigger asChild>
          <div>
            <ToggleGroup
              type="single"
              size="sm"
              variant="outline"
              value={lang}
              onValueChange={(v) => v && setLang(v as "en" | "pl")}
              aria-label="AI output language"
              data-testid="output-language"
            >
              <ToggleGroupItem value="en" className="px-2 font-mono text-[11px]">
                EN
              </ToggleGroupItem>
              <ToggleGroupItem value="pl" className="px-2 font-mono text-[11px]">
                PL
              </ToggleGroupItem>
            </ToggleGroup>
          </div>
        </TooltipTrigger>
        <TooltipContent>Language of AI output</TooltipContent>
      </Tooltip>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="User menu" data-testid="user-menu">
            <span className="flex size-6 items-center justify-center rounded-full bg-primary/15 text-[11px] font-semibold text-primary uppercase">
              {session?.email.charAt(0) ?? <User className="size-3.5" />}
            </span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel className="truncate text-xs font-normal text-muted-foreground">
            {session?.email}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-xs">Theme</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={theme} onValueChange={(v) => setTheme(v as Theme)}>
            <DropdownMenuRadioItem value="light" data-testid="theme-light">
              <Sun className="size-3.5" /> Light
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="dark" data-testid="theme-dark">
              <Moon className="size-3.5" /> Dark
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="system" data-testid="theme-system">
              <Monitor className="size-3.5" /> System
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link to="/settings">
              <Settings /> Settings
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              signOut()
              navigate("/login")
            }}
            data-testid="sign-out"
          >
            <LogOut /> Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  )
}
