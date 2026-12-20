import { Check, ChevronsUpDown, Lock, Plus } from "lucide-react"
import { useI18n } from "@/app/providers/language"
import { useState } from "react"
import { useLocation, useNavigate } from "react-router"
import { toast } from "sonner"
import { useActiveProject } from "@/app/providers/active-project"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useCreateProject } from "@/lib/queries"
import { PlatformIcon } from "@/components/PlatformIcon"

export function ProjectSwitcher({ onNavigate }: { onNavigate?: () => void }) {
  const { project, projects, setActiveProjectId } = useActiveProject()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState("")
  const create = useCreateProject()
  const { t } = useI18n()
  const navigate = useNavigate()
  const location = useLocation()

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    const p = await create.mutateAsync(name.trim())
    setActiveProjectId(p.id)
    setOpen(false)
    setName("")
    toast.success(t("project.created", { name: p.name }))
    navigate(`/projects/${p.id}`)
    onNavigate?.()
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            className="w-full justify-between bg-background px-2.5"
            data-testid="project-switcher"
            aria-label={t("project.switch")}
          >
            <span className="flex min-w-0 items-center gap-2">
              {project && <PlatformIcon platform={project.platform} />}
              <span className="truncate font-medium">{project?.name ?? t("project.none")}</span>
            </span>
            <ChevronsUpDown className="size-3.5 text-muted-foreground" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          className="w-(--radix-dropdown-menu-trigger-width) min-w-56"
        >
          <DropdownMenuLabel className="text-xs text-muted-foreground">
            {t("project.list")}
          </DropdownMenuLabel>
          {projects.map((p) => (
            <DropdownMenuItem
              key={p.id}
              onSelect={() => {
                setActiveProjectId(p.id)
                if (location.pathname.startsWith("/projects/")) navigate(`/projects/${p.id}`)
                onNavigate?.()
              }}
              data-testid={`project-option-${p.id}`}
            >
              <PlatformIcon platform={p.platform} />
              <span className="flex-1 truncate">{p.name}</span>
              {p.isConfidential && (
                <Lock className="size-3 text-warn" aria-label={t("common.confidential")} />
              )}
              {p.id === project?.id && <Check className="size-3.5" />}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setOpen(true)} data-testid="new-project">
            <Plus /> {t("project.new")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <form onSubmit={submit} className="grid gap-4">
            <DialogHeader>
              <DialogTitle>{t("project.new")}</DialogTitle>
              <DialogDescription>{t("project.newHint")}</DialogDescription>
            </DialogHeader>
            <div className="grid gap-1.5">
              <Label htmlFor="new-project-name">{t("common.name")}</Label>
              <Input
                id="new-project-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
                placeholder={t("project.namePlaceholder")}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" disabled={!name.trim() || create.isPending}>
                {t("common.create")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
