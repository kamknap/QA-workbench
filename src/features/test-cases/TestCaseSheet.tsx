import { Plus, Save, Trash2, X } from "lucide-react"
import { useI18n, useOutputLanguage } from "@/app/providers/language"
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
import { toNewTestCase } from "@/lib/api"
import { testCasesToJiraMarkdown, testCasesToPlainText } from "@/lib/format/test-cases"
import {
  useCreateTestCases,
  useDeleteTestCases,
  useLinks,
  useRequirements,
  useUpdateTestCase,
} from "@/lib/queries"
import {
  prioritySchema,
  techniqueSchema,
  testTypeSchema,
  type Priority,
  type TestCase,
  type Technique,
  type TestType,
} from "@/lib/schemas"

/**
 * View and edit one test case. Used by the Test cases page and Coverage.
 * A case with an empty id is new ("Add test case"): saving creates it with the next TC-nnn,
 * linked to the requirements named in its requirementKeys.
 */
export function TestCaseSheet({
  testCase,
  onClose,
  onCreated,
}: {
  testCase: TestCase | null
  onClose: () => void
  onCreated?: (tc: TestCase) => void
}) {
  return (
    <Sheet open={!!testCase} onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        side="right"
        className="w-full gap-0 p-0 sm:max-w-xl"
        data-testid="test-case-sheet"
      >
        {testCase && (
          <Editor key={testCase.id} initial={testCase} onClose={onClose} onCreated={onCreated} />
        )}
      </SheetContent>
    </Sheet>
  )
}

function Editor({
  initial,
  onClose,
  onCreated,
}: {
  initial: TestCase
  onClose: () => void
  onCreated?: (tc: TestCase) => void
}) {
  const { data: requirements = [] } = useRequirements(initial.projectId)
  const { data: links = [] } = useLinks(initial.projectId)
  const { t } = useI18n()
  const { lang: out } = useOutputLanguage()
  const [tc, setTc] = useState(initial)
  const [reqIds, setReqIds] = useState(() =>
    initial.id === ""
      ? requirements.filter((r) => initial.requirementKeys.includes(r.key)).map((r) => r.id)
      : links.filter((l) => l.testCaseId === initial.id).map((l) => l.requirementId),
  )
  const [tagsText, setTagsText] = useState(initial.tags.join(", "))
  const [confirmDelete, setConfirmDelete] = useState(false)
  const isNew = initial.id === ""
  const create = useCreateTestCases(initial.projectId)
  const update = useUpdateTestCase(initial.projectId)
  const del = useDeleteTestCases(initial.projectId)
  const set = <K extends keyof TestCase>(k: K, v: TestCase[K]) =>
    setTc((prev) => ({ ...prev, [k]: v }))
  const setStep = (i: number, k: "action" | "data" | "expected", v: string) =>
    set(
      "steps",
      tc.steps.map((s, j) => (j === i ? { ...s, [k]: v } : s)),
    )
  const withKeys = (): TestCase => ({
    ...tc,
    tags: tagsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    requirementKeys: requirements.filter((r) => reqIds.includes(r.id)).map((r) => r.key),
  })

  const onError = (e: Error) => toast.error(t("common.errorWith", { error: e.message }))
  const save = () => {
    const next = withKeys()
    if (isNew) {
      create.mutate([toNewTestCase(next, reqIds)], {
        onSuccess: ([saved]) => {
          toast.success(t("req.added", { key: saved?.key ?? "" }))
          if (saved) onCreated?.(saved)
          onClose()
        },
        onError,
      })
      return
    }
    update.mutate(
      { tc: next, requirementIds: reqIds },
      {
        onSuccess: () => {
          toast.success(t("tcs.saved", { key: tc.key }))
          onClose()
        },
        onError,
      },
    )
  }

  return (
    <>
      <SheetHeader className="border-b pr-12">
        <SheetTitle className="flex items-baseline gap-2 font-semibold">
          <span className="shrink-0 font-mono text-sm whitespace-nowrap text-muted-foreground">
            {isNew ? t("tcs.newKey") : tc.key}
          </span>
          <span className="truncate">{tc.title || t("tcs.untitled")}</span>
        </SheetTitle>
        <SheetDescription>
          {tc.generated ? t("tcs.generated") : t("tcs.manual")} · {t(`technique.${tc.technique}`)}
        </SheetDescription>
      </SheetHeader>

      <div className="grid flex-1 content-start gap-6 overflow-y-auto px-6 py-5">
        <div className="grid gap-1.5">
          <Label htmlFor="tc-title">{t("req.title")}</Label>
          <Input id="tc-title" value={tc.title} onChange={(e) => set("title", e.target.value)} />
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="col-span-2 grid gap-1.5">
            <span id="tc-status-label" className="text-[13px] font-medium text-muted-foreground">
              {t("filter.status")}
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
                {t("status.draft")}
              </ToggleGroupItem>
              <ToggleGroupItem value="approved" className="flex-1">
                {t("status.approved")}
              </ToggleGroupItem>
            </ToggleGroup>
          </div>
          <Field
            id="tc-type"
            label={t("filter.type")}
            value={tc.type}
            options={testTypeSchema.options.map((v) => ({ value: v, label: t(`type.${v}`) }))}
            onChange={(v) => set("type", v as TestType)}
          />
          <Field
            id="tc-priority"
            label={t("br.priority")}
            value={tc.priority}
            options={prioritySchema.options.map((v) => ({ value: v, label: t(`priority.${v}`) }))}
            onChange={(v) => set("priority", v as Priority)}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="tc-technique">{t("filter.technique")}</Label>
            <Select value={tc.technique} onValueChange={(v) => set("technique", v as Technique)}>
              <SelectTrigger id="tc-technique" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {techniqueSchema.options.map((v) => (
                  <SelectItem key={v} value={v}>
                    {t(`technique.${v}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="tc-tags">{t("tcs.tags")}</Label>
            <Input
              id="tc-tags"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder={t("tcs.tagsPlaceholder")}
            />
          </div>
        </div>

        <fieldset className="grid gap-1.5">
          <legend className="mb-1.5 text-[13px] font-medium text-muted-foreground">
            {t("pc.requirements")}
          </legend>
          <ul className="grid gap-1 sm:grid-cols-2" data-testid="tc-requirements">
            {requirements.map((r) => (
              <li key={r.id}>
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <Checkbox
                    checked={reqIds.includes(r.id)}
                    onCheckedChange={(v) =>
                      setReqIds((ids) => (v ? [...ids, r.id] : ids.filter((x) => x !== r.id)))
                    }
                  />
                  <span className="font-mono text-[13px] text-muted-foreground">{r.key}</span>
                  <span className="truncate">{r.title}</span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>

        <div className="grid gap-1.5">
          <Label htmlFor="tc-pre">{t("tc.preconditions")}</Label>
          <Textarea
            id="tc-pre"
            rows={2}
            value={tc.preconditions}
            onChange={(e) => set("preconditions", e.target.value)}
          />
        </div>

        <fieldset className="grid gap-2">
          <legend className="mb-1.5 text-[13px] font-medium text-muted-foreground">
            {t("tcs.steps")}
          </legend>
          <ol className="grid gap-2" data-testid="tc-steps">
            {tc.steps.map((s, i) => (
              <li
                key={i}
                className="grid grid-cols-[1.25rem_minmax(0,1fr)_2rem] gap-x-2 gap-y-1.5 rounded-2xl bg-card p-3"
              >
                <span className="pt-1.5 font-mono text-[13px] text-muted-foreground">{i + 1}</span>
                <div className="grid gap-1.5 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                  <Input
                    aria-label={t("tc.stepField", { field: t("tc.action"), n: i + 1 })}
                    placeholder={t("tc.action")}
                    value={s.action}
                    onChange={(e) => setStep(i, "action", e.target.value)}
                  />
                  <Input
                    aria-label={t("tc.stepField", { field: t("tc.testData"), n: i + 1 })}
                    placeholder={t("tc.data")}
                    value={s.data}
                    onChange={(e) => setStep(i, "data", e.target.value)}
                    className="font-mono text-[13px]"
                  />
                  <Input
                    aria-label={t("tc.stepField", { field: t("tc.expectedResult"), n: i + 1 })}
                    placeholder={t("tc.expectedResult")}
                    value={s.expected}
                    onChange={(e) => setStep(i, "expected", e.target.value)}
                    className="sm:col-span-2"
                  />
                </div>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t("br.removeStep", { n: i + 1 })}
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
              <Plus /> {t("br.addStep")}
            </Button>
          </div>
        </fieldset>

        {tc.rationale && (
          <p className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground">{t("tcs.rationale")}: </span>
            {tc.rationale}
          </p>
        )}
      </div>

      <SheetFooter className="flex-row flex-wrap items-center justify-between gap-2 border-t">
        {isNew ? (
          <span />
        ) : confirmDelete ? (
          <div className="flex items-center gap-2" role="alert">
            <span className="text-sm">{t("tcs.confirmDelete", { key: tc.key })}</span>
            <Button
              variant="destructive"
              size="sm"
              onClick={() =>
                del.mutate([tc.id], {
                  onSuccess: () => {
                    toast.success(t("tcs.deleted", { key: tc.key }))
                    onClose()
                  },
                  onError,
                })
              }
              data-testid="confirm-delete-tc"
            >
              {t("common.delete")}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>
              {t("common.keep")}
            </Button>
          </div>
        ) : (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setConfirmDelete(true)}
            data-testid="delete-tc"
          >
            <Trash2 /> {t("common.delete")}
          </Button>
        )}
        <div className="flex gap-2">
          <CopyButton
            label="Jira"
            aria-label={t("br.copyJira")}
            getText={() => testCasesToJiraMarkdown([withKeys()], out)}
          />
          <CopyButton
            label={t("br.textLabel")}
            aria-label={t("br.copyText")}
            getText={() => testCasesToPlainText([withKeys()], out)}
            data-testid="copy-tc-text"
          />
          <Button
            size="sm"
            onClick={save}
            disabled={!tc.title.trim() || update.isPending || create.isPending}
            data-testid="save-tc"
          >
            <Save /> {t("common.save")}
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
  options: { value: string; label: string }[]
  onChange: (v: string) => void
}) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
