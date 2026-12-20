import { Circle, CircleDot } from "lucide-react"
import { useMemo, useState } from "react"
import { useActiveProject } from "@/app/providers/active-project"
import { EmptyState, PageHeader } from "@/components/ModuleLayout"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { buildCoverage, filterTestCases, toggleLink, type CoverageFilter } from "@/lib/coverage"
import { useLinks, useRequirements, useSetLinks, useTestCases } from "@/lib/queries"
import {
  TECHNIQUE_LABELS,
  TECHNIQUE_SHORT,
  techniqueSchema,
  testStatusSchema,
  testTypeSchema,
} from "@/lib/schemas"
import { cn } from "@/lib/utils"

function FilterSelect({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string
  label: string
  value: string
  options: { value: string; label: string }[]
  onChange: (v: string) => void
}) {
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="text-[11px] font-medium text-muted-foreground uppercase">
        {label}
      </label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} size="sm" className="w-full min-w-36 capitalize" data-testid={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All</SelectItem>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value} className="capitalize">
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

export function CoveragePage() {
  const { project } = useActiveProject()
  const pid = project?.id ?? ""
  const { data: requirements = [] } = useRequirements(pid)
  const { data: testCases = [] } = useTestCases(pid)
  const { data: links = [] } = useLinks()
  const setLinks = useSetLinks()
  const [filter, setFilter] = useState<Required<CoverageFilter>>({
    technique: "all",
    type: "all",
    status: "all",
  })

  const visible = useMemo(() => filterTestCases(testCases, filter), [testCases, filter])
  const rows = useMemo(
    () => buildCoverage(requirements, visible, links),
    [requirements, visible, links],
  )
  const uncovered = rows.filter((r) => r.count === 0).length

  if (!project) return null

  return (
    <div className="grid gap-4">
      <PageHeader
        title="Coverage matrix"
        description="Requirements × test cases. Click a cell to link or unlink."
      />

      <div className="flex flex-wrap items-end gap-3">
        <FilterSelect
          id="filter-technique"
          label="Technique"
          value={filter.technique}
          options={techniqueSchema.options.map((t) => ({ value: t, label: TECHNIQUE_LABELS[t] }))}
          onChange={(v) => setFilter((f) => ({ ...f, technique: v as typeof f.technique }))}
        />
        <FilterSelect
          id="filter-type"
          label="Type"
          value={filter.type}
          options={testTypeSchema.options.map((t) => ({ value: t, label: t }))}
          onChange={(v) => setFilter((f) => ({ ...f, type: v as typeof f.type }))}
        />
        <FilterSelect
          id="filter-status"
          label="Status"
          value={filter.status}
          options={testStatusSchema.options.map((t) => ({ value: t, label: t }))}
          onChange={(v) => setFilter((f) => ({ ...f, status: v as typeof f.status }))}
        />
        <dl className="ml-auto flex gap-4 text-[13px]" data-testid="coverage-summary">
          <div>
            <dt className="text-[11px] text-muted-foreground uppercase">Covered</dt>
            <dd className="font-mono font-medium">
              {rows.length - uncovered}/{rows.length}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-muted-foreground uppercase">Uncovered</dt>
            <dd className={cn("font-mono font-medium", uncovered > 0 && "text-sev-critical")}>
              {uncovered}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-muted-foreground uppercase">Test cases</dt>
            <dd className="font-mono font-medium">{visible.length}</dd>
          </div>
        </dl>
      </div>

      {requirements.length === 0 ? (
        <EmptyState title="No requirements in this project">
          Save requirements from the Scenario Generator or the Requirement Reviewer.
        </EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-card" data-testid="coverage-matrix">
          <table className="w-full border-collapse text-[13px]">
            <caption className="sr-only">Coverage of requirements by test cases</caption>
            <thead>
              <tr className="border-b">
                <th
                  scope="col"
                  className="sticky left-0 z-10 min-w-52 bg-card px-3 py-2 text-left font-medium"
                >
                  Requirement
                </th>
                <th scope="col" className="px-2 py-2 text-center font-medium">
                  #
                </th>
                {visible.map((tc) => (
                  <th key={tc.id} scope="col" className="px-1 py-2 align-bottom font-normal">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span tabIndex={0} className="grid justify-items-center gap-0.5">
                          <span className="font-mono text-[11px] font-medium">
                            {tc.key.replace("TC-", "")}
                          </span>
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {TECHNIQUE_SHORT[tc.technique]}
                          </span>
                        </span>
                      </TooltipTrigger>
                      <TooltipContent>
                        {tc.key}: {tc.title} · {tc.type} · {tc.status}
                      </TooltipContent>
                    </Tooltip>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ requirement: r, linkedTestCaseIds, count }) => (
                <tr
                  key={r.id}
                  className={cn("border-b last:border-0", count === 0 && "bg-sev-critical/[0.06]")}
                  data-testid={`coverage-row-${r.key}`}
                  data-uncovered={count === 0}
                >
                  <th
                    scope="row"
                    className={cn(
                      "sticky left-0 z-10 bg-card px-3 py-2 text-left font-normal",
                      count === 0 && "bg-[color-mix(in_oklch,var(--card),var(--sev-critical)_6%)]",
                    )}
                  >
                    <span className="mr-1.5 font-mono text-[11px] font-medium text-muted-foreground">
                      {r.key}
                    </span>
                    <span>{r.title}</span>
                    {count === 0 && (
                      <span className="ml-2 rounded border border-sev-critical/40 px-1 py-px text-[10px] font-medium text-sev-critical">
                        Uncovered
                      </span>
                    )}
                  </th>
                  <td className="px-2 py-2 text-center font-mono font-medium">{count}</td>
                  {visible.map((tc) => {
                    const linked = linkedTestCaseIds.has(tc.id)
                    return (
                      <td key={tc.id} className="p-0 text-center">
                        <button
                          type="button"
                          aria-pressed={linked}
                          aria-label={`${linked ? "Unlink" : "Link"} ${tc.key} ${linked ? "from" : "to"} ${r.key}`}
                          onClick={() => setLinks.mutate(toggleLink(links, r.id, tc.id))}
                          className="group inline-flex size-9 items-center justify-center hover:bg-muted"
                          data-testid={`cell-${r.key}-${tc.key}`}
                        >
                          {linked ? (
                            <CircleDot className="size-4 text-primary" aria-hidden />
                          ) : (
                            <Circle
                              className="size-3 text-border group-hover:text-muted-foreground"
                              aria-hidden
                            />
                          )}
                        </button>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
