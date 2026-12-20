import { NavLink } from "react-router"
import { useI18n } from "@/app/providers/language"
import { useActiveProject } from "@/app/providers/active-project"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import { moduleNav, projectNavItem, settingsNavItem, type NavItem } from "../nav"
import { ProjectSwitcher } from "./ProjectSwitcher"

function Item({ item, onNavigate }: { item: NavItem; onNavigate?: () => void }) {
  const Icon = item.icon
  const { t } = useI18n()
  const base =
    "flex h-8 items-center gap-2.5 rounded-full px-3 text-[13px] font-medium transition-colors"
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
            <span className="flex-1 truncate" title={t(item.labelKey)}>
              {t(item.labelKey)}
            </span>
            <span className="rounded border border-sidebar-border px-1.5 py-px font-mono text-[10px] font-normal tracking-tight">
              {t("nav.stage", { n: item.stage ?? "" })}
            </span>
          </span>
        </TooltipTrigger>
        <TooltipContent side="right">{t("nav.comingIn", { n: item.stage ?? "" })}</TooltipContent>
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
            ? "bg-sidebar-accent text-accent-foreground"
            : "text-sidebar-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
        )
      }
    >
      <Icon className="size-4" aria-hidden />
      <span className="truncate">{t(item.labelKey)}</span>
    </NavLink>
  )
}

export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const { project } = useActiveProject()
  const { t } = useI18n()
  return (
    <div className="flex h-full flex-col gap-3 p-3">
      <div className="flex items-center gap-2 px-1 pt-1 pb-1">
        <img src="/favicon.svg" alt="" className="size-5" />
        <span className="text-[15px] font-medium">QA Workbench</span>
      </div>
      <ProjectSwitcher onNavigate={onNavigate} />
      <nav aria-label={t("nav.main")} className="flex flex-1 flex-col gap-0.5 overflow-y-auto">
        <Item item={projectNavItem(project?.id)} onNavigate={onNavigate} />
        <div role="separator" className="mx-2.5 my-2 border-t border-sidebar-border" />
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
