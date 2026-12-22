import { CheckCheck, Code2, ListChecks, Plus, Search, Trash2 } from "lucide-react"
import { useMemo, useState } from "react"
import { useNavigate, useSearchParams } from "react-router"
import { toast } from "sonner"
import { MAX_CODEGEN_CASES } from "@shared/tasks.ts"
import { useActiveProject } from "@/app/providers/active-project"
import { NoProjectState } from "@/components/NoProjectState"
import { useI18n, useOutputLanguage } from "@/app/providers/language"
import { CopyButton } from "@/components/CopyButton"
import { FilterSelect } from "@/components/FilterSelect"
import { EmptyState, PageHeader } from "@/components/ModuleLayout"
import { KeyChip, PriorityBadge, StatusBadge, TypeBadge } from "@/components/StatusBadges"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { filterTestCases, type CoverageFilter } from "@/lib/coverage"
import { testCasesToJiraMarkdown, testCasesToPlainText } from "@/lib/format/test-cases"
import {
  useDeleteTestCases,
  useLinks,
  useRequirements,
  useSetTestCaseStatus,
  useTestCases,
} from "@/lib/queries"
import {
  TECHNIQUE_SHORT,
  techniqueSchema,
  testStatusSchema,
  testTypeSchema,
  type TestCase,
} from "@/lib/schemas"
import { cn } from "@/lib/utils"
import { ExportMenu } from "./ExportMenu"
import { TestCaseSheet } from "./TestCaseSheet"

export function TestCasesPage() {
  const { project, isLoading: projectLoading } = useActiveProject()
  const { t, tp } = useI18n()
  const { lang: out } = useOutputLanguage()
  const pid = project?.id ?? ""
  const { data: testCases = [], isLoading } = useTestCases(pid)
  const { data: requirements = [] } = useRequirements(pid)
  const { data: links = [] } = useLinks(pid)
  const setStatus = useSetTestCaseStatus(pid)
  const del = useDeleteTestCases(pid)
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const [filter, setFilter] = useState<
    Required<CoverageFilter> & { requirement: string; tag: string }
  >({
    technique: "all",
    type: "all",
    status: "all",
    requirement: "all",
    tag: "all",
  })
  /** An unsaved case opened with "Add test case". */
  const [draft, setDraft] = useState<TestCase | null>(null)
  const [query, setQuery] = useState("")
  const [selected, setSelected] = useState<string[]>([])
  const [confirmDelete, setConfirmDelete] = useState(false)

  // The open test case lives in the URL (?tc=<id>), so it can be linked and reloaded.
  const openId = params.get("tc")
  const open = testCases.find((x) => x.id === openId) ?? null
  const openCase = (id: string | null) =>
    setParams((p) => {
      if (id) p.set("tc", id)
      else p.delete("tc")
      return p
    })

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    const linked = (tc: TestCase) =>
      filter.requirement === "all" ||
      links.some((l) => l.testCaseId === tc.id && l.requirementId === filter.requirement)
    return filterTestCases(testCases, filter).filter(
      (tc) =>
        linked(tc) &&
        (filter.tag === "all" || tc.tags.includes(filter.tag)) &&
        (!q ||
          tc.key.toLowerCase().includes(q) ||
          tc.title.toLowerCase().includes(q) ||
          tc.tags.some((tag) => tag.includes(q))),
    )
  }, [testCases, filter, query, links])

  if (!project) return projectLoading ? null : <NoProjectState />

  const tags = [...new Set(testCases.flatMap((tc) => tc.tags))].sort()
  const addCase = () =>
    setDraft({
      id: "",
      projectId: project.id,
      key: "",
      title: "",
      preconditions: "",
      steps: [{ action: "", data: "", expected: "" }],
      type: "positive",
      technique: "other",
      priority: "medium",
      tags: [],
      status: "draft",
      generated: false,
      requirementKeys: [],
      rationale: "",
    })

  const reqKeysOf = (tc: TestCase) =>
    requirements
      .filter((r) => links.some((l) => l.testCaseId === tc.id && l.requirementId === r.id))
      .map((r) => r.key)
  const selectedCases = testCases.filter((x) => selected.includes(x.id))
  const allVisibleSelected = visible.length > 0 && visible.every((x) => selected.includes(x.id))
  const toggle = (id: string) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))

  const bulkStatus = (status: TestCase["status"]) =>
    setStatus.mutate(
      { ids: selected, status },
      {
        onSuccess: (n) =>
          toast.success(tp("tcl.statusSet", n, { status: t(`status.${status}`).toLowerCase() })),
        onError: (e) => toast.error(t("common.errorWith", { error: e.message })),
      },
    )

  return (
    <div className="grid gap-4">
      <PageHeader
        title={t("tcl.title")}
        description={t("tcl.description")}
        actions={
          <div className="flex flex-wrap gap-2">
            <ExportMenu
              cases={() =>
                (selected.length > 0 ? selectedCases : visible).map((tc) => ({
                  ...tc,
                  requirementKeys: reqKeysOf(tc),
                }))
              }
              selectedCount={selected.length}
              requirements={requirements}
              projectName={project.name}
            />
            <Button onClick={addCase} data-testid="add-test-case">
              <Plus /> {t("tcl.add")}
            </Button>
          </div>
        }
      />

      <div className="flex flex-wrap items-end gap-3">
        <div className="grid w-full gap-1 sm:w-56">
          <label htmlFor="tc-search" className="text-[13px] font-medium text-muted-foreground">
            {t("tcl.search")}
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              id="tc-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("tcl.searchPlaceholder")}
              className="pl-8"
              data-testid="tc-search"
            />
          </div>
        </div>
        <FilterSelect
          id="filter-requirement"
          label={t("filter.requirement")}
          value={filter.requirement}
          options={requirements.map((r) => ({ value: r.id, label: `${r.key} ${r.title}` }))}
          onChange={(v) => setFilter((f) => ({ ...f, requirement: v }))}
        />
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
        {tags.length > 0 && (
          <FilterSelect
            id="filter-tag"
            label={t("filter.tag")}
            value={filter.tag}
            options={tags.map((v) => ({ value: v, label: v }))}
            onChange={(v) => setFilter((f) => ({ ...f, tag: v }))}
          />
        )}
      </div>

      {selected.length > 0 && (
        <div
          className="sticky top-14 z-10 flex flex-wrap items-center gap-2 rounded-full bg-raised/90 py-2 pr-2 pl-5 shadow-lift backdrop-blur max-md:rounded-2xl md:top-3"
          data-testid="bulk-bar"
        >
          <span className="mr-auto text-sm">
            <span className="font-medium">{tp("tcl.selected", selected.length)}</span>
          </span>
          {confirmDelete ? (
            <>
              <span className="text-sm" role="alert">
                {tp("tcl.confirmDelete", selected.length)}
              </span>
              <Button
                variant="destructive"
                size="sm"
                onClick={() =>
                  del.mutate(selected, {
                    onSuccess: (n) => {
                      toast.success(tp("tcl.deleted", n))
                      setSelected([])
                      setConfirmDelete(false)
                    },
                    onError: (e) => toast.error(t("common.errorWith", { error: e.message })),
                  })
                }
                data-testid="confirm-bulk-delete"
              >
                {t("common.delete")}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>
                {t("common.keep")}
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => bulkStatus("approved")}
                data-testid="bulk-approve"
              >
                <CheckCheck /> {t("tcl.approve")}
              </Button>
              <Button variant="outline" size="sm" onClick={() => bulkStatus("draft")}>
                {t("tcl.setDraft")}
              </Button>
              <CopyButton
                label="Jira"
                aria-label={t("tcl.copySelected")}
                getText={() => testCasesToJiraMarkdown(selectedCases, out)}
              />
              <CopyButton
                label={t("br.textLabel")}
                aria-label={t("tcl.copySelectedText")}
                getText={() => testCasesToPlainText(selectedCases, out)}
                data-testid="copy-selected-text"
              />
              <Button
                variant="outline"
                size="sm"
                disabled={selectedCases.length > MAX_CODEGEN_CASES}
                title={
                  selectedCases.length > MAX_CODEGEN_CASES
                    ? t("tcl.generateCodeMax", { max: MAX_CODEGEN_CASES })
                    : undefined
                }
                onClick={() =>
                  navigate("/code", { state: { testCaseIds: selectedCases.map((c) => c.id) } })
                }
                data-testid="bulk-generate-code"
              >
                <Code2 /> {t("tcl.generateCode")}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setConfirmDelete(true)}
                data-testid="bulk-delete"
              >
                <Trash2 /> {t("common.delete")}
              </Button>
            </>
          )}
        </div>
      )}

      {!isLoading && testCases.length === 0 ? (
        <EmptyState icon={<ListChecks />} title={t("tcl.emptyTitle")}>
          {t("tcl.emptyBody")}
        </EmptyState>
      ) : visible.length === 0 ? (
        <EmptyState title={t("tcl.noMatch")} />
      ) : (
        <>
          {/* Desktop: table */}
          <div className="hidden overflow-x-auto md:block" data-testid="tc-table">
            <table className="w-full text-sm">
              <caption className="sr-only">{t("tcl.title")}</caption>
              <thead className="text-left text-[13px] text-muted-foreground">
                <tr className="border-b">
                  <th scope="col" className="w-9 px-3 py-2">
                    <Checkbox
                      aria-label={t("tcl.selectAll")}
                      checked={allVisibleSelected}
                      onCheckedChange={(v) =>
                        setSelected(
                          v
                            ? [...new Set([...selected, ...visible.map((x) => x.id)])]
                            : selected.filter((id) => !visible.some((x) => x.id === id)),
                        )
                      }
                    />
                  </th>
                  <th scope="col" className="px-2 py-2 font-medium">
                    {t("tcl.col.key")}
                  </th>
                  <th scope="col" className="px-2 py-2 font-medium">
                    {t("req.title")}
                  </th>
                  <th scope="col" className="px-2 py-2 font-medium">
                    {t("filter.type")}
                  </th>
                  <th scope="col" className="px-2 py-2 font-medium">
                    {t("filter.technique")}
                  </th>
                  <th scope="col" className="px-2 py-2 font-medium">
                    {t("br.priority")}
                  </th>
                  <th scope="col" className="px-2 py-2 font-medium">
                    {t("pc.requirements")}
                  </th>
                  <th scope="col" className="px-2 py-2 font-medium">
                    {t("filter.status")}
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    {t("tcs.steps")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((tc) => (
                  <tr
                    key={tc.id}
                    className={cn(
                      "border-b last:border-0 hover:bg-card",
                      selected.includes(tc.id) && "bg-tint/60 hover:bg-tint",
                    )}
                    data-testid={`tc-row-${tc.key}`}
                  >
                    <td className="px-3 py-2.5">
                      <Checkbox
                        aria-label={t("tcl.select", { key: tc.key })}
                        checked={selected.includes(tc.id)}
                        onCheckedChange={() => toggle(tc.id)}
                      />
                    </td>
                    <td className="px-2 py-2.5">
                      <KeyChip>{tc.key}</KeyChip>
                    </td>
                    <td className="w-full min-w-48 px-2 py-2.5">
                      <button
                        type="button"
                        onClick={() => openCase(tc.id)}
                        title={tc.title}
                        className="line-clamp-2 block w-full text-left font-medium break-words hover:text-primary"
                      >
                        {tc.title}
                      </button>
                    </td>
                    <td className="px-2 py-2.5">
                      <TypeBadge value={tc.type} />
                    </td>
                    <td
                      className="px-2 py-1.5 font-mono text-[13px]"
                      title={t(`technique.${tc.technique}`)}
                    >
                      {TECHNIQUE_SHORT[tc.technique]}
                    </td>
                    <td className="px-2 py-2.5">
                      <PriorityBadge value={tc.priority} />
                    </td>
                    <td className="px-2 py-1.5 font-mono text-[13px] text-muted-foreground">
                      {reqKeysOf(tc).join(", ") || "—"}
                    </td>
                    <td className="px-2 py-2.5">
                      <StatusBadge value={tc.status} />
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono text-[13px]">
                      {tc.steps.length}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Phone: cards */}
          <ul className="divide-y md:hidden" data-testid="tc-cards">
            {visible.map((tc) => (
              <li
                key={tc.id}
                className={cn(
                  "-mx-2 flex items-start gap-2.5 px-2 py-3.5",
                  selected.includes(tc.id) && "bg-tint",
                )}
              >
                <Checkbox
                  aria-label={t("tcl.select", { key: tc.key })}
                  checked={selected.includes(tc.id)}
                  onCheckedChange={() => toggle(tc.id)}
                  className="mt-0.5"
                />
                <button
                  type="button"
                  onClick={() => openCase(tc.id)}
                  className="grid min-w-0 flex-1 gap-1.5 text-left"
                >
                  <span className="flex items-baseline gap-2">
                    <KeyChip>{tc.key}</KeyChip>
                    <span className="font-medium">{tc.title}</span>
                  </span>
                  <span className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
                    <TypeBadge value={tc.type} />
                    <StatusBadge value={tc.status} />
                    <span className="font-mono text-[12px] text-muted-foreground">
                      {TECHNIQUE_SHORT[tc.technique]} ·{" "}
                      {reqKeysOf(tc).join(", ") || t("tcl.noRequirement")}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      <TestCaseSheet
        testCase={open ?? draft}
        onClose={() => {
          setDraft(null)
          openCase(null)
        }}
      />
    </div>
  )
}
