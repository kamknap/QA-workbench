import { Circle, CircleDot } from "lucide-react"
import { useMemo, useState } from "react"
import { useActiveProject } from "@/app/providers/active-project"
import { NoProjectState } from "@/components/NoProjectState"
import { useI18n } from "@/app/providers/language"
import { EmptyState, PageHeader } from "@/components/ModuleLayout"
import { FilterSelect } from "@/components/FilterSelect"
import { TestCaseSheet } from "@/features/test-cases/TestCaseSheet"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { buildCoverage, filterTestCases, type CoverageFilter } from "@/lib/coverage"
import { useLinks, useRequirements, useToggleLink, useTestCases } from "@/lib/queries"
import { TECHNIQUE_SHORT, techniqueSchema, testStatusSchema, testTypeSchema } from "@/lib/schemas"
import { cn } from "@/lib/utils"

export function CoveragePage() {
  const { project, isLoading: projectLoading } = useActiveProject()
  const { t } = useI18n()
  const pid = project?.id ?? ""
  const { data: requirements = [] } = useRequirements(pid)
  const { data: testCases = [] } = useTestCases(pid)
  const { data: links = [] } = useLinks(pid)
  const toggle = useToggleLink(pid)
  const [filter, setFilter] = useState<Required<CoverageFilter>>({
    technique: "all",
    type: "all",
    status: "all",
  })

  const [openId, setOpenId] = useState<string | null>(null)
  const visible = useMemo(() => filterTestCases(testCases, filter), [testCases, filter])
  const rows = useMemo(
    () => buildCoverage(requirements, visible, links),
    [requirements, visible, links],
  )
  const uncovered = rows.filter((r) => r.count === 0).length

  if (!project) return projectLoading ? null : <NoProjectState />

  return (
    <div className="grid gap-4">
      <PageHeader title={t("cov.title")} description={t("cov.description")} />

      <div className="flex flex-wrap items-end gap-3">
        <FilterSelect
          id="filter-technique"
          label={t("filter.technique")}
          value={filter.technique}
          options={techniqueSchema.options.map((v) => ({ value: v, label: t(`technique.${v}`) }))}
          onChange={(v) => setFilter((f) => ({ ...f, technique: v as typeof f.technique }))}
        />
        <FilterSelect
          id="filter-type"
          label={t("filter.type")}
          value={filter.type}
          options={testTypeSchema.options.map((v) => ({ value: v, label: t(`type.${v}`) }))}
          onChange={(v) => setFilter((f) => ({ ...f, type: v as typeof f.type }))}
        />
        <FilterSelect
          id="filter-status"
          label={t("filter.status")}
          value={filter.status}
          options={testStatusSchema.options.map((v) => ({ value: v, label: t(`status.${v}`) }))}
          onChange={(v) => setFilter((f) => ({ ...f, status: v as typeof f.status }))}
        />
        <dl className="ml-auto flex gap-4 text-sm" data-testid="coverage-summary">
          <div>
            <dt className="text-[13px] text-muted-foreground">{t("cov.covered")}</dt>
            <dd className="font-mono font-medium">
              {rows.length - uncovered}/{rows.length}
            </dd>
          </div>
          <div>
            <dt className="text-[13px] text-muted-foreground">{t("cov.uncovered")}</dt>
            <dd className={cn("font-mono font-medium", uncovered > 0 && "text-sev-critical")}>
              {uncovered}
            </dd>
          </div>
          <div>
            <dt className="text-[13px] text-muted-foreground">{t("cov.testCases")}</dt>
            <dd className="font-mono font-medium">{visible.length}</dd>
          </div>
        </dl>
      </div>

      {requirements.length === 0 ? (
        <EmptyState title={t("cov.noReqTitle")}>{t("cov.noReqBody")}</EmptyState>
      ) : (
        <div className="overflow-x-auto" data-testid="coverage-matrix">
          <table className="w-full border-collapse text-sm">
            <caption className="sr-only">{t("cov.caption")}</caption>
            <thead>
              <tr className="border-b">
                <th
                  scope="col"
                  className="sticky left-0 z-10 min-w-52 bg-background px-3 py-2 text-left font-medium"
                >
                  {t("cov.requirement")}
                </th>
                <th scope="col" className="px-2 py-2 text-center font-medium">
                  #
                </th>
                {visible.map((tc) => (
                  <th key={tc.id} scope="col" className="px-1 py-2 align-bottom font-normal">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          onClick={() => setOpenId(tc.id)}
                          aria-label={t("cov.open", { key: tc.key, title: tc.title })}
                          className="mx-auto grid justify-items-center gap-0.5 rounded-lg px-1 py-0.5 hover:bg-muted"
                          data-testid={`open-${tc.key}`}
                        >
                          <span className="font-mono text-[12px] font-medium">
                            {tc.key.replace("TC-", "")}
                          </span>
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {TECHNIQUE_SHORT[tc.technique]}
                          </span>
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>
                        {tc.key}: {tc.title} · {t(`type.${tc.type}`)} · {t(`status.${tc.status}`)}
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
                      "sticky left-0 z-10 bg-background px-3 py-2 text-left font-normal",
                      count === 0 &&
                        "bg-[color-mix(in_oklch,var(--background),var(--sev-critical)_6%)]",
                    )}
                  >
                    <span className="mr-1.5 font-mono text-[12px] font-medium text-muted-foreground">
                      {r.key}
                    </span>
                    <span>{r.title}</span>
                    {count === 0 && (
                      <span className="ml-2 rounded-full bg-sev-critical/12 px-2 py-0.5 text-[11px] font-medium text-sev-critical">
                        {t("cov.uncoveredBadge")}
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
                          aria-label={t(linked ? "cov.unlink" : "cov.link", {
                            tc: tc.key,
                            req: r.key,
                          })}
                          onClick={() =>
                            toggle.mutate({
                              link: { requirementId: r.id, testCaseId: tc.id },
                              linked: !linked,
                            })
                          }
                          className="group inline-flex size-10 items-center justify-center hover:bg-muted"
                          data-testid={`cell-${r.key}-${tc.key}`}
                        >
                          {linked ? (
                            <CircleDot className="size-4 text-primary" aria-hidden />
                          ) : (
                            <Circle
                              className="size-3 text-control group-hover:text-muted-foreground"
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
      <TestCaseSheet
        testCase={testCases.find((x) => x.id === openId) ?? null}
        onClose={() => setOpenId(null)}
      />
    </div>
  )
}
