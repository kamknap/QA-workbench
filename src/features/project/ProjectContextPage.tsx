import { Lock, Save, Trash2 } from "lucide-react"
import { useI18n } from "@/app/providers/language"
import { useEffect, useState } from "react"
import { Link, Navigate, useNavigate, useParams } from "react-router"
import { toast } from "sonner"
import { useActiveProject } from "@/app/providers/active-project"
import { PageHeader, Panel } from "@/components/ModuleLayout"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import {
  useAssets,
  useBugReports,
  useDeleteProject,
  useRequirements,
  useSaveProject,
} from "@/lib/queries"
import { cn } from "@/lib/utils"
import type { Platform, Project } from "@/lib/schemas"
import { RequirementList } from "@/features/requirements/RequirementList"
import { PairListEditor } from "./PairListEditor"
import { ScreenshotGrid } from "./ScreenshotGrid"

export function ProjectContextPage() {
  const { projectId } = useParams()
  const { projects, isLoading, setActiveProjectId, project: active } = useActiveProject()
  const project = projects.find((p) => p.id === projectId)

  // Opening a project's URL makes it the active project.
  useEffect(() => {
    if (project && active?.id !== project.id) setActiveProjectId(project.id)
  }, [project, active?.id, setActiveProjectId])

  if (isLoading) return null
  if (!project) return <Navigate to={active ? `/projects/${active.id}` : "/projects"} replace />
  return <ProjectEditor key={project.id + project.updatedAt} project={project} />
}

function ProjectEditor({ project }: { project: Project }) {
  const [draft, setDraft] = useState(project)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const save = useSaveProject()
  const remove = useDeleteProject()
  const { projects, setActiveProjectId } = useActiveProject()
  const navigate = useNavigate()
  const { t } = useI18n()
  const dirty = JSON.stringify(draft) !== JSON.stringify(project)
  const set = <K extends keyof Project>(k: K, v: Project[K]) => setDraft((d) => ({ ...d, [k]: v }))

  const { data: requirements = [] } = useRequirements(project.id)
  const { data: reports = [] } = useBugReports(project.id)
  const { data: shots = [] } = useAssets(project.id)

  const onSave = () =>
    save.mutate(
      { ...draft, name: draft.name.trim() || project.name },
      {
        onSuccess: () => toast.success(t("pc.saved")),
        onError: (e) => toast.error(t("common.errorWith", { error: e.message })),
      },
    )

  const onDelete = () =>
    remove.mutate(project.id, {
      onSuccess: () => {
        const next = projects.find((p) => p.id !== project.id)
        if (next) setActiveProjectId(next.id)
        toast.success(t("pc.deleted", { name: project.name }))
        navigate(next ? `/projects/${next.id}` : "/projects")
      },
      onError: (e) => toast.error(t("common.errorWith", { error: e.message })),
    })

  return (
    <div className={cn("grid gap-4", dirty && "pb-16 md:pb-0")}>
      <PageHeader
        title={t("pc.title")}
        description={t("pc.description")}
        actions={
          <>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setConfirmDelete(true)}
              data-testid="delete-project"
            >
              <Trash2 /> {t("common.delete")}
            </Button>
            <Button
              size="sm"
              onClick={onSave}
              disabled={!dirty || save.isPending}
              data-testid="save-project"
              className="max-md:hidden"
            >
              <Save /> {dirty ? t("pc.saveChanges") : t("pc.savedState")}
            </Button>
          </>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] xl:items-start">
        <div className="grid gap-4">
          <Panel title={t("pc.general")}>
            <div className="grid gap-3">
              <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
                <div className="grid gap-1.5">
                  <Label htmlFor="project-name">{t("common.name")}</Label>
                  <Input
                    id="project-name"
                    value={draft.name}
                    onChange={(e) => set("name", e.target.value)}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="project-platform">{t("pc.platform")}</Label>
                  <Select
                    value={draft.platform}
                    onValueChange={(v) => set("platform", v as Platform)}
                  >
                    <SelectTrigger
                      id="project-platform"
                      className="w-full"
                      data-testid="project-platform"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="web">{t("platform.web")}</SelectItem>
                      <SelectItem value="desktop">{t("pc.desktopWindows")}</SelectItem>
                      <SelectItem value="mobile">{t("platform.mobile")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="project-description">{t("pc.description.label")}</Label>
                <Textarea
                  id="project-description"
                  rows={4}
                  value={draft.description}
                  onChange={(e) => set("description", e.target.value)}
                  placeholder={t("pc.description.placeholder")}
                />
              </div>
            </div>
          </Panel>

          <Panel
            title={t("pc.requirements")}
            actions={
              <Link to="/requirements" className="text-[12px] text-primary hover:underline">
                {t("pc.openFullList")}
              </Link>
            }
          >
            <RequirementList projectId={project.id} compact />
          </Panel>

          <Panel title={t("pc.environments")}>
            <PairListEditor
              id="environments"
              items={draft.environments}
              keyField="name"
              valueField="details"
              keyLabel={t("common.name")}
              valueLabel={t("pc.env.details")}
              addLabel={t("pc.env.add")}
              onChange={(v) => set("environments", v)}
            />
          </Panel>
          <Panel title={t("pc.devices")}>
            <PairListEditor
              id="devices"
              items={draft.devices}
              keyField="name"
              valueField="details"
              keyLabel={t("pc.device.name")}
              valueLabel={t("pc.device.details")}
              addLabel={t("pc.device.add")}
              onChange={(v) => set("devices", v)}
            />
          </Panel>

          <Panel title={t("pc.glossary")}>
            <PairListEditor
              id="glossary"
              items={draft.glossary}
              keyField="term"
              valueField="definition"
              keyLabel={t("pc.term")}
              valueLabel={t("pc.definition")}
              addLabel={t("pc.term.add")}
              onChange={(v) => set("glossary", v)}
            />
          </Panel>

          <Panel title={t("pc.roles")}>
            <PairListEditor
              id="roles"
              items={draft.roles}
              keyField="name"
              valueField="description"
              keyLabel={t("pc.role")}
              valueLabel={t("pc.description.label")}
              addLabel={t("pc.role.add")}
              onChange={(v) => set("roles", v)}
            />
          </Panel>
        </div>

        <div className="grid gap-4">
          <Panel title={t("pc.dataProtection")}>
            <div className="flex items-start justify-between gap-4">
              <div className="grid gap-1">
                <Label htmlFor="confidential" className="flex items-center gap-1.5">
                  <Lock className="size-3.5 text-warn" aria-hidden /> {t("pc.confidential")}
                </Label>
                <p className="text-[13px] text-muted-foreground">{t("pc.confidentialBody")}</p>
                <p className="text-[13px] text-muted-foreground" data-testid="free-tier-note">
                  {t("pc.freeTier")}
                </p>
              </div>
              <Switch
                id="confidential"
                checked={draft.isConfidential}
                onCheckedChange={(v) => set("isConfidential", v)}
                data-testid="confidential-switch"
              />
            </div>
          </Panel>
          <Panel title={t("pc.screenshots")}>
            <ScreenshotGrid projectId={project.id} />
          </Panel>
        </div>
      </div>

      {/* Mobile: sticky save bar, shown while there are unsaved changes */}
      <div
        hidden={!dirty}
        className="fixed inset-x-0 bottom-0 z-10 border-t bg-background/95 p-3 backdrop-blur md:hidden"
      >
        <Button
          className="w-full"
          onClick={onSave}
          disabled={!dirty || save.isPending}
          data-testid="save-project-mobile"
        >
          <Save /> {dirty ? t("pc.saveChanges") : t("pc.savedState")}
        </Button>
      </div>

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("pc.deleteTitle", { name: project.name })}</DialogTitle>
            <DialogDescription>{t("pc.deleteBody")}</DialogDescription>
          </DialogHeader>
          <p className="text-[13px]" data-testid="delete-project-counts">
            {t("pc.deleteCounts", {
              requirements: requirements.length,
              reports: reports.length,
              shots: shots.length,
            })}
          </p>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="ghost">{t("common.cancel")}</Button>
            </DialogClose>
            <Button
              variant="destructive"
              onClick={onDelete}
              disabled={remove.isPending}
              data-testid="confirm-delete-project"
            >
              {t("pc.deleteProject")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
