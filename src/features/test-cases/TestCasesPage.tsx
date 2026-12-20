import { CheckCheck, FilePen, ListChecks, Search, Trash2 } from "lucide-react"
import { useMemo, useState } from "react"
import { Link, useSearchParams } from "react-router"
import { toast } from "sonner"
import { useActiveProject } from "@/app/providers/active-project"
import { CopyButton } from "@/components/CopyButton"
import { FilterSelect } from "@/components/FilterSelect"
import { EmptyState, PageHeader } from "@/components/ModuleLayout"
import { KeyChip, PriorityBadge, StatusBadge, TypeBadge } from "@/components/StatusBadges"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { filterTestCases, type CoverageFilter } from "@/lib/coverage"
import { testCasesToJiraMarkdown } from "@/lib/format/test-cases"
import {
  useDeleteTestCases,
  useLinks,
  useRequirements,
  useSetTestCaseStatus,
  useTestCases,
} from "@/lib/queries"
import {
  TECHNIQUE_LABELS,
  TECHNIQUE_SHORT,
  techniqueSchema,
  testStatusSchema,
  testTypeSchema,
  type TestCase,
} from "@/lib/schemas"
import { cn } from "@/lib/utils"
import { TestCaseSheet } from "./TestCaseSheet"

export function TestCasesPage() {
  const { project } = useActiveProject()
  const pid = project?.id ?? ""
  const { data: testCases = [], isLoading } = useTestCases(pid)
  const { data: requirements = [] } = useRequirements(pid)
  const { data: links = [] } = useLinks()
  const setStatus = useSetTestCaseStatus(pid)
  const del = useDeleteTestCases(pid)
  const [params, setParams] = useSearchParams()
  const [filter, setFilter] = useState<Required<CoverageFilter> & { requirement: string }>({
    technique: "all",
    type: "all",
    status: "all",
    requirement: "all",
  })
  const [query, setQuery] = useState("")
  const [selected, setSelected] = useState<string[]>([])
  const [confirmDelete, setConfirmDelete] = useState(false)

  // The open test case lives in the URL (?tc=<id>), so it can be linked and reloaded.
  const openId = params.get("tc")
  const open = testCases.find((t) => t.id === openId) ?? null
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
        (!q ||
          tc.key.toLowerCase().includes(q) ||
          tc.title.toLowerCase().includes(q) ||
          tc.tags.some((t) => t.includes(q))),
    )
  }, [testCases, filter, query, links])

  if (!project) return null

  const reqKeysOf = (tc: TestCase) =>
    requirements
      .filter((r) => links.some((l) => l.testCaseId === tc.id && l.requirementId === r.id))
      .map((r) => r.key)
  const selectedCases = testCases.filter((t) => selected.includes(t.id))
  const allVisibleSelected = visible.length > 0 && visible.every((t) => selected.includes(t.id))
  const toggle = (id: string) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))

  const bulkStatus = (status: TestCase["status"]) =>
    setStatus.mutate(
      { ids: selected, status },
      { onSuccess: (n) => toast.success(`${n} test cases set to ${status}`) },
    )

  return (
    <div className="grid gap-4">
      <PageHeader
        title="Test cases"
        description="Every saved test case of this project. Open one to edit it."
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link to="/scenarios">
              <FilePen /> Generate or write new
            </Link>
          </Button>
        }
      />

      <div className="flex flex-wrap items-end gap-3">
        <div className="grid w-full gap-1 sm:w-56">
          <label htmlFor="tc-search" className="text-[12px] font-medium text-muted-foreground">
            Search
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
              placeholder="Key, title or tag"
              className="h-7 pl-8"
              data-testid="tc-search"
            />
          </div>
        </div>
        <FilterSelect
          id="filter-requirement"
          label="Requirement"
          value={filter.requirement}
          options={requirements.map((r) => ({ value: r.id, label: `${r.key} ${r.title}` }))}
          onChange={(v) => setFilter((f) => ({ ...f, requirement: v }))}
        />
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
      </div>

      {selected.length > 0 && (
        <div
          className="sticky top-12 z-10 flex flex-wrap items-center gap-2 rounded-lg border bg-background/95 px-3 py-2 backdrop-blur"
          data-testid="bulk-bar"
        >
          <span className="mr-auto text-[13px]">
            <span className="font-medium">{selected.length} selected</span>
          </span>
          {confirmDelete ? (
            <>
              <span className="text-[13px]" role="alert">
                Delete {selected.length} test cases and their links?
              </span>
              <Button
                variant="destructive"
                size="sm"
                onClick={() =>
                  del.mutate(selected, {
                    onSuccess: (n) => {
                      toast.success(`${n} test cases deleted`)
                      setSelected([])
                      setConfirmDelete(false)
                    },
                  })
                }
                data-testid="confirm-bulk-delete"
              >
                Delete
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>
                Keep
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
                <CheckCheck /> Approve
              </Button>
              <Button variant="outline" size="sm" onClick={() => bulkStatus("draft")}>
                Set to draft
              </Button>
              <CopyButton
                label="Jira"
                aria-label="Copy selected as Markdown (Jira)"
                getText={() => testCasesToJiraMarkdown(selectedCases)}
              />
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setConfirmDelete(true)}
                data-testid="bulk-delete"
              >
                <Trash2 /> Delete
              </Button>
            </>
          )}
        </div>
      )}

      {!isLoading && testCases.length === 0 ? (
        <EmptyState icon={<ListChecks />} title="No test cases yet">
          Generate them from a requirement or write them by hand in{" "}
          <Link to="/scenarios" className="text-primary hover:underline">
            Scenarios
          </Link>
          .
        </EmptyState>
      ) : visible.length === 0 ? (
        <EmptyState title="No test cases match these filters" />
      ) : (
        <>
          {/* Desktop: table */}
          <div
            className="hidden overflow-x-auto rounded-lg border bg-card md:block"
            data-testid="tc-table"
          >
            <table className="w-full text-[13px]">
              <caption className="sr-only">Test cases</caption>
              <thead className="text-left text-[12px] text-muted-foreground">
                <tr className="border-b">
                  <th scope="col" className="w-9 px-3 py-2">
                    <Checkbox
                      aria-label="Select all shown test cases"
                      checked={allVisibleSelected}
                      onCheckedChange={(v) =>
                        setSelected(
                          v
                            ? [...new Set([...selected, ...visible.map((t) => t.id)])]
                            : selected.filter((id) => !visible.some((t) => t.id === id)),
                        )
                      }
                    />
                  </th>
                  <th scope="col" className="px-2 py-2 font-medium">
                    Key
                  </th>
                  <th scope="col" className="px-2 py-2 font-medium">
                    Title
                  </th>
                  <th scope="col" className="px-2 py-2 font-medium">
                    Type
                  </th>
                  <th scope="col" className="px-2 py-2 font-medium">
                    Technique
                  </th>
                  <th scope="col" className="px-2 py-2 font-medium">
                    Priority
                  </th>
                  <th scope="col" className="px-2 py-2 font-medium">
                    Requirements
                  </th>
                  <th scope="col" className="px-2 py-2 font-medium">
                    Status
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    Steps
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((tc) => (
                  <tr
                    key={tc.id}
                    className={cn(
                      "border-b last:border-0 hover:bg-muted/50",
                      selected.includes(tc.id) && "bg-accent/40",
                    )}
                    data-testid={`tc-row-${tc.key}`}
                  >
                    <td className="px-3 py-1.5">
                      <Checkbox
                        aria-label={`Select ${tc.key}`}
                        checked={selected.includes(tc.id)}
                        onCheckedChange={() => toggle(tc.id)}
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <KeyChip>{tc.key}</KeyChip>
                    </td>
                    <td className="max-w-80 px-2 py-1.5">
                      <button
                        type="button"
                        onClick={() => openCase(tc.id)}
                        className="truncate text-left font-medium hover:underline"
                      >
                        {tc.title}
                      </button>
                    </td>
                    <td className="px-2 py-1.5">
                      <TypeBadge value={tc.type} />
                    </td>
                    <td
                      className="px-2 py-1.5 font-mono text-[12px]"
                      title={TECHNIQUE_LABELS[tc.technique]}
                    >
                      {TECHNIQUE_SHORT[tc.technique]}
                    </td>
                    <td className="px-2 py-1.5">
                      <PriorityBadge value={tc.priority} />
                    </td>
                    <td className="px-2 py-1.5 font-mono text-[12px] text-muted-foreground">
                      {reqKeysOf(tc).join(", ") || "—"}
                    </td>
                    <td className="px-2 py-1.5">
                      <StatusBadge value={tc.status} />
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono text-[12px]">
                      {tc.steps.length}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Phone: cards */}
          <ul className="grid gap-2 md:hidden" data-testid="tc-cards">
            {visible.map((tc) => (
              <li
                key={tc.id}
                className={cn(
                  "flex items-start gap-2.5 rounded-lg border bg-card p-3",
                  selected.includes(tc.id) && "border-primary/50",
                )}
              >
                <Checkbox
                  aria-label={`Select ${tc.key}`}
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
                  <span className="flex flex-wrap items-center gap-1.5">
                    <TypeBadge value={tc.type} />
                    <StatusBadge value={tc.status} />
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {TECHNIQUE_SHORT[tc.technique]} ·{" "}
                      {reqKeysOf(tc).join(", ") || "no requirement"}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      <TestCaseSheet testCase={open} onClose={() => openCase(null)} />
    </div>
  )
}
