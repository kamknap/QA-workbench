import { Lock, Save, Trash2 } from "lucide-react"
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
import { useDeleteProject, useSaveProject } from "@/lib/queries"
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
  if (!project) return <Navigate to={active ? `/projects/${active.id}` : "/settings"} replace />
  return <ProjectEditor key={project.id + project.updatedAt} project={project} />
}

function ProjectEditor({ project }: { project: Project }) {
  const [draft, setDraft] = useState(project)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const save = useSaveProject()
  const remove = useDeleteProject()
  const { projects, setActiveProjectId } = useActiveProject()
  const navigate = useNavigate()
  const dirty = JSON.stringify(draft) !== JSON.stringify(project)
  const set = <K extends keyof Project>(k: K, v: Project[K]) => setDraft((d) => ({ ...d, [k]: v }))

  const onSave = () =>
    save.mutate(draft, { onSuccess: () => toast.success("Project context saved") })

  const onDelete = async () => {
    await remove.mutateAsync(project.id)
    const next = projects.find((p) => p.id !== project.id)
    if (next) setActiveProjectId(next.id)
    toast.success(`Project "${project.name}" deleted`)
    navigate(next ? `/projects/${next.id}` : "/settings")
  }

  return (
    <div className={cn("grid gap-4", dirty && "pb-16 md:pb-0")}>
      <PageHeader
        title="Project context"
        description="Shared by every AI module: keep it short and factual."
        actions={
          <>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setConfirmDelete(true)}
              data-testid="delete-project"
            >
              <Trash2 /> Delete
            </Button>
            <Button
              size="sm"
              onClick={onSave}
              disabled={!dirty || save.isPending}
              data-testid="save-project"
              className="max-md:hidden"
            >
              <Save /> {dirty ? "Save changes" : "Saved"}
            </Button>
          </>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] xl:items-start">
        <div className="grid gap-4">
          <Panel title="General">
            <div className="grid gap-3">
              <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
                <div className="grid gap-1.5">
                  <Label htmlFor="project-name">Name</Label>
                  <Input
                    id="project-name"
                    value={draft.name}
                    onChange={(e) => set("name", e.target.value)}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="project-platform">Platform</Label>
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
                      <SelectItem value="web">Web</SelectItem>
                      <SelectItem value="desktop">Desktop (Windows)</SelectItem>
                      <SelectItem value="mobile">Mobile</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="project-description">Description</Label>
                <Textarea
                  id="project-description"
                  rows={4}
                  value={draft.description}
                  onChange={(e) => set("description", e.target.value)}
                  placeholder="What the application does, who uses it, main flows."
                />
              </div>
            </div>
          </Panel>

          <Panel
            title="Requirements"
            actions={
              <Link to="/requirements" className="text-[12px] text-primary hover:underline">
                Open full list
              </Link>
            }
          >
            <RequirementList projectId={project.id} compact />
          </Panel>

          <Panel title="Environments">
            <PairListEditor
              id="environments"
              items={draft.environments}
              keyField="name"
              valueField="details"
              keyLabel="Name"
              valueLabel="Details (URL, build, test data, notes)"
              addLabel="Add environment"
              onChange={(v) => set("environments", v)}
            />
          </Panel>
          <Panel title="Devices and browsers">
            <PairListEditor
              id="devices"
              items={draft.devices}
              keyField="name"
              valueField="details"
              keyLabel="Device or browser"
              valueLabel="Details (OS, version, resolution)"
              addLabel="Add device"
              onChange={(v) => set("devices", v)}
            />
          </Panel>

          <Panel title="Glossary">
            <PairListEditor
              id="glossary"
              items={draft.glossary}
              keyField="term"
              valueField="definition"
              keyLabel="Term"
              valueLabel="Definition"
              addLabel="Add term"
              onChange={(v) => set("glossary", v)}
            />
          </Panel>

          <Panel title="User roles">
            <PairListEditor
              id="roles"
              items={draft.roles}
              keyField="name"
              valueField="description"
              keyLabel="Role"
              valueLabel="Description"
              addLabel="Add role"
              onChange={(v) => set("roles", v)}
            />
          </Panel>
        </div>

        <div className="grid gap-4">
          <Panel title="Data protection">
            <div className="flex items-start justify-between gap-4">
              <div className="grid gap-1">
                <Label htmlFor="confidential" className="flex items-center gap-1.5">
                  <Lock className="size-3.5 text-warn" aria-hidden /> Contains confidential data
                </Label>
                <p className="text-[13px] text-muted-foreground">
                  Turns off every AI action for this project, in the UI and on the server. Editing
                  and exports keep working.
                </p>
                <p className="text-[13px] text-muted-foreground" data-testid="free-tier-note">
                  On the Gemini free tier Google may use what you send to improve its products. Keep
                  personal data, credentials and client secrets out of every project.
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
          <Panel title="Screenshots">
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
          <Save /> {dirty ? "Save changes" : "Saved"}
        </Button>
      </div>

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete "{project.name}"?</DialogTitle>
            <DialogDescription>
              The project, its screenshots and all saved results will be deleted. This cannot be
              undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="ghost">Cancel</Button>
            </DialogClose>
            <Button variant="destructive" onClick={onDelete} data-testid="confirm-delete-project">
              Delete project
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
