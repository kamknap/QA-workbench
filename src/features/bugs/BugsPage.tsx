import { FilePen, ListTodo, Search } from "lucide-react"
import { useMemo, useState } from "react"
import { Link, useSearchParams } from "react-router"
import { useActiveProject } from "@/app/providers/active-project"
import { useI18n } from "@/app/providers/language"
import { FilterSelect } from "@/components/FilterSelect"
import { EmptyState, PageHeader } from "@/components/ModuleLayout"
import { NoProjectState } from "@/components/NoProjectState"
import { BugStatusBadge, KeyChip, PriorityBadge, SeverityBadge } from "@/components/StatusBadges"
import { Button } from "@/components/ui/button"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Input } from "@/components/ui/input"
import { DEFAULT_BUG_FILTER, filterBugs, type BugFilter } from "@/lib/bug-tracker"
import { useBugReports } from "@/lib/queries"
import { BUG_STATUSES, prioritySchema, severitySchema } from "@/lib/schemas"
import { BugSheet } from "./BugSheet"

/** The bug tracker (SPEC 5.1a): every saved report of the project with its status. */
export function BugsPage() {
  const { project, isLoading: projectLoading } = useActiveProject()
  const { t, locale } = useI18n()
  const pid = project?.id ?? ""
  const { data: bugs = [], isLoading } = useBugReports(pid)
  const [filter, setFilter] = useState<BugFilter>(DEFAULT_BUG_FILTER)
  const [params, setParams] = useSearchParams()
  const visible = useMemo(() => filterBugs(bugs, filter), [bugs, filter])
  const fmt = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" })

  // The open bug lives in the URL (?bug=<id>), so it can be linked and reloaded.
  const openId = params.get("bug")
  const open = bugs.find((b) => b.id === openId) ?? null
  const openBug = (id: string | null) =>
    setParams((p) => {
      if (id) p.set("bug", id)
      else p.delete("bug")
      return p
    })

  if (!project) return projectLoading ? null : <NoProjectState />

  const set = <K extends keyof BugFilter>(k: K, v: BugFilter[K]) =>
    setFilter((f) => ({ ...f, [k]: v }))

  const count = (status: BugFilter["status"]) =>
    filterBugs(bugs, { ...DEFAULT_BUG_FILTER, status }).length
  const quick = [
    { value: "active", label: t("bugs.active"), count: count("active") },
    { value: "closed", label: t("bugs.closed"), count: count("closed") },
    { value: "all", label: t("common.all"), count: bugs.length },
  ]

  return (
    <div className="grid gap-4">
      <PageHeader
        title={t("bugs.title")}
        description={t("bugs.description")}
        actions={
          <Button asChild>
            <Link to="/bug-report">
              <FilePen /> {t("bugs.new")}
            </Link>
          </Button>
        }
      />

      <div className="flex flex-wrap items-end gap-3">
        <ToggleGroup
          type="single"
          variant="outline"
          value={filter.status}
          onValueChange={(v) => v && set("status", v as BugFilter["status"])}
          aria-label={t("bugs.quickFilter")}
          className="max-sm:w-full"
          data-testid="bug-quick-filter"
        >
          {quick.map((q) => (
            <ToggleGroupItem key={q.value} value={q.value} className="max-sm:flex-1">
              {q.label} <span className="text-muted-foreground">{q.count}</span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <div className="grid w-full gap-1 sm:w-56">
          <label htmlFor="bug-search" className="text-[13px] font-medium text-muted-foreground">
            {t("bugs.search")}
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              id="bug-search"
              value={filter.query}
              onChange={(e) => set("query", e.target.value)}
              placeholder={t("bugs.searchPlaceholder")}
              className="pl-8"
              data-testid="bug-search"
            />
          </div>
        </div>
        <FilterSelect
          id="filter-bug-status"
          label={t("filter.status")}
          value={filter.status}
          options={[
            { value: "active", label: t("bugs.active") },
            ...BUG_STATUSES.map((s) => ({ value: s, label: t(`bugStatus.${s}`) })),
          ]}
          onChange={(v) => set("status", v as BugFilter["status"])}
        />
        <FilterSelect
          id="filter-severity"
          label={t("br.severity")}
          value={filter.severity}
          options={severitySchema.options.map((v) => ({ value: v, label: t(`severity.${v}`) }))}
          onChange={(v) => set("severity", v as BugFilter["severity"])}
        />
        <FilterSelect
          id="filter-priority"
          label={t("br.priority")}
          value={filter.priority}
          options={prioritySchema.options.map((v) => ({ value: v, label: t(`priority.${v}`) }))}
          onChange={(v) => set("priority", v as BugFilter["priority"])}
        />
        {bugs.length > 0 && (
          <p className="ml-auto text-[13px] text-muted-foreground" data-testid="bug-count">
            {t("bugs.count", { shown: visible.length, total: bugs.length })}
          </p>
        )}
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
      ) : bugs.length === 0 ? (
        <EmptyState icon={<ListTodo />} title={t("bugs.emptyTitle")}>
          {t("bugs.emptyBody")}{" "}
          <Link to="/bug-report" className="text-primary hover:underline">
            {t("nav.bugReport")}
          </Link>
        </EmptyState>
      ) : visible.length === 0 ? (
        <EmptyState title={t("bugs.noMatch")} />
      ) : (
        <>
          {/* Desktop: table */}
          <div className="hidden overflow-x-auto md:block" data-testid="bug-table">
            <table className="w-full text-sm">
              <caption className="sr-only">{t("bugs.title")}</caption>
              <thead className="text-left text-[13px] text-muted-foreground">
                <tr className="border-b">
                  <th scope="col" className="px-3 py-2 font-medium">
                    {t("bugs.col.key")}
                  </th>
                  <th scope="col" className="px-2 py-2 font-medium">
                    {t("bugs.col.title")}
                  </th>
                  <th scope="col" className="px-2 py-2 font-medium">
                    {t("br.severity")}
                  </th>
                  <th scope="col" className="px-2 py-2 font-medium">
                    {t("br.priority")}
                  </th>
                  <th scope="col" className="px-2 py-2 font-medium">
                    {t("filter.status")}
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    {t("bugs.col.changed")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((b) => (
                  <tr
                    key={b.id}
                    className="border-b last:border-0 hover:bg-card"
                    data-testid={`bug-row-${b.key}`}
                  >
                    <td className="px-3 py-2.5">
                      <KeyChip>{b.key}</KeyChip>
                    </td>
                    <td className="max-w-96 px-2 py-2.5">
                      <button
                        type="button"
                        onClick={() => openBug(b.id)}
                        className="block max-w-full truncate text-left font-medium hover:text-primary"
                      >
                        {b.title}
                      </button>
                    </td>
                    <td className="px-2 py-2.5">
                      <SeverityBadge value={b.severity} />
                    </td>
                    <td className="px-2 py-2.5">
                      <PriorityBadge value={b.priority} />
                    </td>
                    <td className="px-2 py-2.5">
                      <BugStatusBadge value={b.status} />
                    </td>
                    <td className="px-3 py-1.5 text-right text-[13px] text-muted-foreground">
                      <time dateTime={b.statusChangedAt}>
                        {fmt.format(new Date(b.statusChangedAt))}
                      </time>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Phone: cards */}
          <ul className="divide-y md:hidden" data-testid="bug-cards">
            {visible.map((b) => (
              <li key={b.id}>
                <button
                  type="button"
                  onClick={() => openBug(b.id)}
                  className="grid w-full gap-1.5 py-3.5 text-left"
                >
                  <span className="flex items-baseline gap-2">
                    <KeyChip>{b.key}</KeyChip>
                    <span className="font-medium">{b.title}</span>
                  </span>
                  <span className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
                    <BugStatusBadge value={b.status} />
                    <SeverityBadge value={b.severity} />
                    <PriorityBadge value={b.priority} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      <BugSheet bug={open} onClose={() => openBug(null)} />
    </div>
  )
}
