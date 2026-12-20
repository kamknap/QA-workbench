import { Plus, Save, Trash2, X } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { CopyButton } from "@/components/CopyButton"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { testCasesToJiraMarkdown } from "@/lib/format/test-cases"
import { useDeleteTestCases, useLinks, useRequirements, useUpdateTestCase } from "@/lib/queries"
import {
  prioritySchema,
  TECHNIQUE_LABELS,
  techniqueSchema,
  testTypeSchema,
  type Priority,
  type TestCase,
  type Technique,
  type TestType,
} from "@/lib/schemas"

/** View and edit one saved test case. Used by the Test cases page and Coverage. */
export function TestCaseSheet({
  testCase,
  onClose,
}: {
  testCase: TestCase | null
  onClose: () => void
}) {
  return (
    <Sheet open={!!testCase} onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        side="right"
        className="w-full gap-0 p-0 sm:max-w-xl"
        data-testid="test-case-sheet"
      >
        {testCase && <Editor key={testCase.id} initial={testCase} onClose={onClose} />}
      </SheetContent>
    </Sheet>
  )
}

function Editor({ initial, onClose }: { initial: TestCase; onClose: () => void }) {
  const { data: requirements = [] } = useRequirements(initial.projectId)
  const { data: links = [] } = useLinks()
  const [tc, setTc] = useState(initial)
  const [reqIds, setReqIds] = useState(() =>
    links.filter((l) => l.testCaseId === initial.id).map((l) => l.requirementId),
  )
  const [confirmDelete, setConfirmDelete] = useState(false)
  const update = useUpdateTestCase(initial.projectId)
  const del = useDeleteTestCases(initial.projectId)
  const set = <K extends keyof TestCase>(k: K, v: TestCase[K]) => setTc((t) => ({ ...t, [k]: v }))
  const setStep = (i: number, k: "action" | "data" | "expected", v: string) =>
    set(
      "steps",
      tc.steps.map((s, j) => (j === i ? { ...s, [k]: v } : s)),
    )
  const withKeys = (): TestCase => ({
    ...tc,
    requirementKeys: requirements.filter((r) => reqIds.includes(r.id)).map((r) => r.key),
  })

  const save = () =>
    update.mutate(
      { tc: withKeys(), requirementIds: reqIds },
      {
        onSuccess: () => {
          toast.success(`${tc.key} saved`)
          onClose()
        },
      },
    )

  return (
    <>
      <SheetHeader className="border-b pr-12">
        <SheetTitle className="flex items-baseline gap-2 font-normal">
          <span className="font-mono text-[13px] text-muted-foreground">{tc.key}</span>
          <span className="truncate">{tc.title || "Untitled test case"}</span>
        </SheetTitle>
        <SheetDescription>
          {tc.generated ? "Generated" : "Written manually"} · {TECHNIQUE_LABELS[tc.technique]}
        </SheetDescription>
      </SheetHeader>

      <div className="grid flex-1 content-start gap-4 overflow-y-auto p-4">
        <div className="grid gap-1.5">
          <Label htmlFor="tc-title">Title</Label>
          <Input id="tc-title" value={tc.title} onChange={(e) => set("title", e.target.value)} />
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="col-span-2 grid gap-1.5">
            <span id="tc-status-label" className="text-sm font-medium">
              Status
            </span>
            <ToggleGroup
              type="single"
              variant="outline"
              value={tc.status}
              onValueChange={(v) => v && set("status", v as TestCase["status"])}
              aria-labelledby="tc-status-label"
              className="w-full"
              data-testid="tc-status"
            >
              <ToggleGroupItem value="draft" className="flex-1">
                Draft
              </ToggleGroupItem>
              <ToggleGroupItem value="approved" className="flex-1">
                Approved
              </ToggleGroupItem>
            </ToggleGroup>
          </div>
          <Field
            id="tc-type"
            label="Type"
            value={tc.type}
            options={testTypeSchema.options}
            onChange={(v) => set("type", v as TestType)}
          />
          <Field
            id="tc-priority"
            label="Priority"
            value={tc.priority}
            options={prioritySchema.options}
            onChange={(v) => set("priority", v as Priority)}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="tc-technique">Technique</Label>
            <Select value={tc.technique} onValueChange={(v) => set("technique", v as Technique)}>
              <SelectTrigger id="tc-technique" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {techniqueSchema.options.map((t) => (
                  <SelectItem key={t} value={t}>
                    {TECHNIQUE_LABELS[t]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="tc-tags">Tags</Label>
            <Input
              id="tc-tags"
              value={tc.tags.join(", ")}
              onChange={(e) =>
                set(
                  "tags",
                  e.target.value
                    .split(",")
                    .map((t) => t.trim())
                    .filter(Boolean),
                )
              }
              placeholder="cart, smoke"
            />
          </div>
        </div>

        <fieldset className="grid gap-1.5">
          <legend className="mb-1.5 text-sm font-medium">Requirements</legend>
          <ul className="grid gap-1 sm:grid-cols-2" data-testid="tc-requirements">
            {requirements.map((r) => (
              <li key={r.id}>
                <label className="flex cursor-pointer items-center gap-2 text-[13px]">
                  <Checkbox
                    checked={reqIds.includes(r.id)}
                    onCheckedChange={(v) =>
                      setReqIds((ids) => (v ? [...ids, r.id] : ids.filter((x) => x !== r.id)))
                    }
                  />
                  <span className="font-mono text-[12px] text-muted-foreground">{r.key}</span>
                  <span className="truncate">{r.title}</span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>

        <div className="grid gap-1.5">
          <Label htmlFor="tc-pre">Preconditions</Label>
          <Textarea
            id="tc-pre"
            rows={2}
            value={tc.preconditions}
            onChange={(e) => set("preconditions", e.target.value)}
          />
        </div>

        <fieldset className="grid gap-2">
          <legend className="mb-1.5 text-sm font-medium">Steps</legend>
          <ol className="grid gap-2" data-testid="tc-steps">
            {tc.steps.map((s, i) => (
              <li
                key={i}
                className="grid grid-cols-[1.25rem_minmax(0,1fr)_1.75rem] gap-x-2 gap-y-1.5 rounded-md border bg-background p-2"
              >
                <span className="pt-1.5 font-mono text-[12px] text-muted-foreground">{i + 1}</span>
                <div className="grid gap-1.5 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                  <Input
                    aria-label={`Action, step ${i + 1}`}
                    placeholder="Action"
                    value={s.action}
                    onChange={(e) => setStep(i, "action", e.target.value)}
                  />
                  <Input
                    aria-label={`Test data, step ${i + 1}`}
                    placeholder="Data"
                    value={s.data}
                    onChange={(e) => setStep(i, "data", e.target.value)}
                    className="font-mono text-[12px]"
                  />
                  <Input
                    aria-label={`Expected result, step ${i + 1}`}
                    placeholder="Expected result"
                    value={s.expected}
                    onChange={(e) => setStep(i, "expected", e.target.value)}
                    className="sm:col-span-2"
                  />
                </div>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove step ${i + 1}`}
                  disabled={tc.steps.length === 1}
                  onClick={() =>
                    set(
                      "steps",
                      tc.steps.filter((_, j) => j !== i),
                    )
                  }
                  className="text-muted-foreground"
                >
                  <X />
                </Button>
              </li>
            ))}
          </ol>
          <div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => set("steps", [...tc.steps, { action: "", data: "", expected: "" }])}
            >
              <Plus /> Add step
            </Button>
          </div>
        </fieldset>

        {tc.rationale && (
          <p className="text-[13px] text-muted-foreground">
            <span className="font-medium text-foreground">Rationale: </span>
            {tc.rationale}
          </p>
        )}
      </div>

      <SheetFooter className="flex-row flex-wrap items-center justify-between gap-2 border-t">
        {confirmDelete ? (
          <div className="flex items-center gap-2" role="alert">
            <span className="text-[13px]">Delete {tc.key}?</span>
            <Button
              variant="destructive"
              size="sm"
              onClick={() =>
                del.mutate([tc.id], {
                  onSuccess: () => {
                    toast.success(`${tc.key} deleted`)
                    onClose()
                  },
                })
              }
              data-testid="confirm-delete-tc"
            >
              Delete
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>
              Keep
            </Button>
          </div>
        ) : (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setConfirmDelete(true)}
            data-testid="delete-tc"
          >
            <Trash2 /> Delete
          </Button>
        )}
        <div className="flex gap-2">
          <CopyButton
            label="Jira"
            aria-label="Copy as Markdown (Jira)"
            getText={() => testCasesToJiraMarkdown([withKeys()])}
          />
          <Button
            size="sm"
            onClick={save}
            disabled={!tc.title.trim() || update.isPending}
            data-testid="save-tc"
          >
            <Save /> Save
          </Button>
        </div>
      </SheetFooter>
    </>
  )
}

function Field({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string
  label: string
  value: string
  options: readonly string[]
  onChange: (v: string) => void
}) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="w-full capitalize">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o} value={o} className="capitalize">
              {o}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
