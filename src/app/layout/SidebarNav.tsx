import { useId, useState } from "react"
import { ChevronRight } from "lucide-react"
import { NavLink } from "react-router"
import { useI18n } from "@/app/providers/language"
import { useActiveProject } from "@/app/providers/active-project"
import { ConfidentialBadge } from "@/components/ConfidentialBadge"
import { cn } from "@/lib/utils"
import { moduleNav, projectNavItem, settingsNavItem, type NavItem } from "../nav"
import { ProjectSwitcher } from "./ProjectSwitcher"

const row =
  "flex min-h-9 w-full items-center gap-2.5 rounded-[9px] px-2.5 text-left text-sm transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 max-md:min-h-11"

function Item({ item, onNavigate }: { item: NavItem; onNavigate?: () => void }) {
  const Icon = item.icon
  const { t } = useI18n()
  return (
    <NavLink
      to={item.to}
      onClick={onNavigate}
      data-testid={item.testId}
      className={({ isActive }) =>
        cn(
          row,
          "group font-medium text-sidebar-foreground",
          isActive ? "bg-sidebar-active shadow-segment" : "hover:bg-accent",
        )
      }
    >
      <Icon
        className="size-4 text-muted-foreground group-aria-[current=page]:text-primary"
        aria-hidden
      />
      <span className="truncate">{t(item.labelKey)}</span>
    </NavLink>
  )
}

/** Modules of later stages, folded into one row so they do not crowd the working ones. */
function UpcomingModules({ items }: { items: NavItem[] }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const listId = useId()
  if (items.length === 0) return null
  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={listId}
        className={cn(row, "text-muted-foreground hover:bg-accent")}
        data-testid="nav-upcoming"
      >
        <ChevronRight
          className={cn("size-4 transition-transform", open && "rotate-90")}
          aria-hidden
        />
        {t("nav.upcoming", { n: items.length })}
      </button>
      <ul id={listId} hidden={!open} className="pb-1">
        {items.map((item) => (
          <li
            key={item.to}
            data-testid={item.testId}
            className="flex justify-between gap-2 py-1 pr-2.5 pl-9 text-[13px] text-muted-foreground"
          >
            <span className="truncate" title={t(item.labelKey)}>
              {t(item.labelKey)}
            </span>
            <span className="shrink-0">{t("nav.stage", { n: item.stage ?? "" })}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const { project } = useActiveProject()
  const { t } = useI18n()
  return (
    <div className="flex h-full flex-col gap-3 px-3 pt-5 pb-4">
      <div className="flex items-center gap-2.5 px-2 pb-1">
        <img src="/favicon.svg" alt="" className="size-6.5" />
        <span className="text-base font-semibold tracking-tight">QA Workbench</span>
      </div>
      <div className="grid justify-items-start gap-1.5">
        <ProjectSwitcher onNavigate={onNavigate} />
        {project?.isConfidential && (
          <div className="px-2.5 max-md:hidden">
            <ConfidentialBadge />
          </div>
        )}
      </div>
      <nav
        aria-label={t("nav.main")}
        className="-mx-1 flex flex-1 flex-col gap-0.5 overflow-y-auto p-1"
      >
        <Item item={projectNavItem(project?.id)} onNavigate={onNavigate} />
        {moduleNav
          .filter((item) => !item.disabled)
          .map((item) => (
            <Item key={item.to} item={item} onNavigate={onNavigate} />
          ))}
        <UpcomingModules items={moduleNav.filter((item) => item.disabled)} />
        <div className="mt-auto pt-3">
          <Item item={settingsNavItem} onNavigate={onNavigate} />
        </div>
      </nav>
    </div>
  )
}
