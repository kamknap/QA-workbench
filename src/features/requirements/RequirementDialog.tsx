import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { useSaveRequirement } from "@/lib/queries"
import type { Requirement } from "@/lib/schemas"

export type RequirementDraft = Omit<Requirement, "id"> & { id?: string }

/** Create or edit one requirement. Mount it with a `key` so each opening starts fresh. */
export function RequirementDialog({
  initial,
  open,
  onOpenChange,
}: {
  initial: RequirementDraft
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [draft, setDraft] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const save = useSaveRequirement(initial.projectId)
  const isNew = !initial.id
  const valid = draft.key.trim() !== "" && draft.title.trim() !== ""

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!valid) return
    save.mutate(
      { ...draft, key: draft.key.trim(), title: draft.title.trim() },
      {
        onSuccess: (r) => {
          toast.success(`${r.key} ${isNew ? "added" : "saved"}`)
          onOpenChange(false)
        },
        onError: (err) => setError(err.message),
      },
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={submit} className="grid gap-4" data-testid="requirement-form">
          <DialogHeader>
            <DialogTitle>{isNew ? "New requirement" : `Edit ${initial.key}`}</DialogTitle>
            <DialogDescription>
              Paste a user story or requirement. Use the Jira key if it has one.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-[8rem_minmax(0,1fr)]">
            <div className="grid gap-1.5">
              <Label htmlFor="req-key">Key</Label>
              <Input
                id="req-key"
                value={draft.key}
                onChange={(e) => {
                  setError(null)
                  setDraft({ ...draft, key: e.target.value })
                }}
                className="font-mono"
                aria-invalid={!!error}
                aria-describedby={error ? "req-error" : undefined}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="req-title">Title</Label>
              <Input
                id="req-title"
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder="Apply a discount code"
                autoFocus
              />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="req-body">Description and acceptance criteria</Label>
            <Textarea
              id="req-body"
              rows={6}
              value={draft.body}
              onChange={(e) => setDraft({ ...draft, body: e.target.value })}
              placeholder={"As a … I want … so that …\n\nAcceptance criteria:\n- …"}
            />
          </div>
          {error && (
            <p id="req-error" role="alert" className="text-[13px] text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!valid || save.isPending}
              data-testid="save-requirement"
            >
              {isNew ? "Add requirement" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
