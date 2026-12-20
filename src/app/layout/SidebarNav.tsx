import { NavLink } from "react-router"
import { useActiveProject } from "@/app/providers/active-project"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import { moduleNav, projectNavItem, settingsNavItem, type NavItem } from "../nav"
import { ProjectSwitcher } from "./ProjectSwitcher"

function Item({ item, onNavigate }: { item: NavItem; onNavigate?: () => void }) {
  const Icon = item.icon
  const base =
    "flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13px] font-medium transition-colors"
  if (item.disabled) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            role="link"
            aria-disabled="true"
            tabIndex={0}
            data-testid={item.testId}
            className={cn(base, "cursor-not-allowed text-sidebar-foreground/45")}
          >
            <Icon className="size-4" aria-hidden />
            <span className="flex-1 truncate" title={item.label}>
              {item.label}
            </span>
            <span className="rounded border border-sidebar-border px-1.5 py-px font-mono text-[10px] font-normal tracking-tight">
              Stage {item.stage}
            </span>
          </span>
        </TooltipTrigger>
        <TooltipContent side="right">Coming in Stage {item.stage}</TooltipContent>
      </Tooltip>
    )
  }
  return (
    <NavLink
      to={item.to}
      onClick={onNavigate}
      data-testid={item.testId}
      className={({ isActive }) =>
        cn(
          base,
          isActive
            ? "bg-sidebar-accent text-foreground"
            : "text-sidebar-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
        )
      }
    >
      <Icon className="size-4" aria-hidden />
      <span className="truncate">{item.label}</span>
    </NavLink>
  )
}

export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const { project } = useActiveProject()
  return (
    <div className="flex h-full flex-col gap-3 p-3">
      <div className="flex items-center gap-2 px-1 pt-1 pb-1">
        <img src="/favicon.svg" alt="" className="size-5" />
        <span className="text-[13px] font-semibold tracking-tight">QA Workbench</span>
      </div>
      <ProjectSwitcher onNavigate={onNavigate} />
      <nav aria-label="Main" className="flex flex-1 flex-col gap-0.5 overflow-y-auto">
        <Item item={projectNavItem(project?.id)} onNavigate={onNavigate} />
        <p className="mt-3 mb-1 px-2.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
          Modules
        </p>
        {moduleNav.map((item) => (
          <Item key={item.to} item={item} onNavigate={onNavigate} />
        ))}
        <div className="mt-auto pt-3">
          <Item item={settingsNavItem} onNavigate={onNavigate} />
        </div>
      </nav>
    </div>
  )
}
