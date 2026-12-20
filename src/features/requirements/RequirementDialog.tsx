import { useState } from "react"
import { useI18n } from "@/app/providers/language"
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
import { KeyTakenError } from "@/lib/mock-api"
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
  const { t } = useI18n()
  const isNew = !initial.id
  const valid = draft.key.trim() !== "" && draft.title.trim() !== ""

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!valid) return
    save.mutate(
      { ...draft, key: draft.key.trim(), title: draft.title.trim() },
      {
        onSuccess: (r) => {
          toast.success(t(isNew ? "req.added" : "req.savedToast", { key: r.key }))
          onOpenChange(false)
        },
        onError: (err) =>
          setError(
            err instanceof KeyTakenError ? t("req.keyTaken", { key: err.key }) : err.message,
          ),
      },
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={submit} className="grid gap-4" data-testid="requirement-form">
          <DialogHeader>
            <DialogTitle>
              {isNew ? t("req.new") : t("req.editTitle", { key: initial.key })}
            </DialogTitle>
            <DialogDescription>{t("req.dialogBody")}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-[8rem_minmax(0,1fr)]">
            <div className="grid gap-1.5">
              <Label htmlFor="req-key">{t("req.key")}</Label>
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
              <Label htmlFor="req-title">{t("req.title")}</Label>
              <Input
                id="req-title"
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder={t("req.titlePlaceholder")}
                autoFocus
              />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="req-body">{t("req.body")}</Label>
            <Textarea
              id="req-body"
              rows={6}
              value={draft.body}
              onChange={(e) => setDraft({ ...draft, body: e.target.value })}
              placeholder={t("req.bodyPlaceholder")}
            />
          </div>
          {error && (
            <p id="req-error" role="alert" className="text-[13px] text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {t("common.cancel")}
            </Button>
            <Button
              type="submit"
              disabled={!valid || save.isPending}
              data-testid="save-requirement"
            >
              {isNew ? t("req.add") : t("common.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
