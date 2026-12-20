import { FolderPlus } from "lucide-react"
import { useState } from "react"
import { useNavigate } from "react-router"
import { toast } from "sonner"
import { useActiveProject } from "@/app/providers/active-project"
import { useI18n } from "@/app/providers/language"
import { EmptyState } from "@/components/ModuleLayout"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useCreateProject } from "@/lib/queries"

/** Shown by module pages when the user has no project yet. */
export function NoProjectState() {
  const [name, setName] = useState("")
  const create = useCreateProject()
  const { setActiveProjectId } = useActiveProject()
  const navigate = useNavigate()
  const { t } = useI18n()

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    create.mutate(name.trim(), {
      onSuccess: (p) => {
        setActiveProjectId(p.id)
        toast.success(t("project.created", { name: p.name }))
        navigate(`/projects/${p.id}`)
      },
      onError: (err) => toast.error(t("common.errorWith", { error: err.message })),
    })
  }

  return (
    <EmptyState icon={<FolderPlus />} title={t("noProject.title")} data-testid="no-project">
      <p>{t("noProject.body")}</p>
      <form onSubmit={submit} className="mt-4 flex items-end gap-2 text-left">
        <div className="grid flex-1 gap-1.5">
          <Label htmlFor="first-project-name">{t("common.name")}</Label>
          <Input
            id="first-project-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("project.namePlaceholder")}
          />
        </div>
        <Button type="submit" disabled={!name.trim() || create.isPending}>
          {t("common.create")}
        </Button>
      </form>
    </EmptyState>
  )
}
