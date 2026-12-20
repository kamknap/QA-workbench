import { ListChecks, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react"
import { useState } from "react"
import { useNavigate } from "react-router"
import { toast } from "sonner"
import { EmptyState } from "@/components/ModuleLayout"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useDeleteRequirement, useLinks, useRequirements } from "@/lib/queries"
import { nextRequirementKey } from "@/lib/requirement-key"
import { cn } from "@/lib/utils"
import { RequirementDialog, type RequirementDraft } from "./RequirementDialog"

/**
 * Requirements of one project with add / edit / delete.
 * `compact` is the Project context variant: titles only, no descriptions.
 */
export function RequirementList({
  projectId,
  compact = false,
}: {
  projectId: string
  compact?: boolean
}) {
  const { data: requirements = [], isLoading } = useRequirements(projectId)
  const { data: links = [] } = useLinks()
  const del = useDeleteRequirement(projectId)
  const navigate = useNavigate()
  const [editing, setEditing] = useState<{ draft: RequirementDraft; n: number } | null>(null)

  const openNew = () =>
    setEditing({
      n: Date.now(),
      draft: {
        projectId,
        key: nextRequirementKey(requirements.map((r) => r.key)),
        title: "",
        body: "",
      },
    })

  const addButton = (
    <Button
      variant={compact ? "ghost" : "default"}
      size="sm"
      onClick={openNew}
      data-testid="add-requirement"
    >
      <Plus /> Add requirement
    </Button>
  )

  return (
    <div className="grid gap-2" data-testid="requirement-list">
      {!isLoading && requirements.length === 0 ? (
        compact ? (
          <p className="text-[13px] text-muted-foreground">
            No requirements yet. Add the user stories you will test; every module can use them.
          </p>
        ) : (
          <EmptyState icon={<ListChecks />} title="No requirements yet">
            Add user stories or paste them from Jira. Scenarios and Coverage use them.
          </EmptyState>
        )
      ) : (
        <ul className={cn("grid", compact ? "divide-y rounded-md border" : "gap-2")}>
          {requirements.map((r) => {
            const count = links.filter((l) => l.requirementId === r.id).length
            return (
              <li
                key={r.id}
                data-testid={`requirement-${r.key}`}
                className={cn(
                  "flex items-start gap-2",
                  compact ? "px-2.5 py-1.5" : "rounded-lg border bg-card p-3",
                )}
              >
                <button
                  type="button"
                  onClick={() => setEditing({ draft: r, n: Date.now() })}
                  className="grid min-w-0 flex-1 gap-1 text-left"
                >
                  <span className="flex min-w-0 items-baseline gap-2">
                    <span className="shrink-0 font-mono text-[11px] font-medium text-muted-foreground">
                      {r.key}
                    </span>
                    <span
                      className={cn(
                        "font-medium hover:underline",
                        compact && "truncate text-[13px]",
                      )}
                    >
                      {r.title}
                    </span>
                  </span>
                  {!compact && r.body && (
                    <span className="line-clamp-2 text-[13px] text-muted-foreground">{r.body}</span>
                  )}
                </button>
                <span
                  className={cn(
                    "mt-px shrink-0 rounded-md border px-1.5 py-px font-mono text-[11px]",
                    count === 0
                      ? "border-sev-critical/40 text-sev-critical"
                      : "text-muted-foreground",
                  )}
                  title={`${count} linked test cases`}
                >
                  {count} TC
                </span>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Actions for ${r.key}`}
                      className="-my-0.5"
                    >
                      <MoreHorizontal />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => setEditing({ draft: r, n: Date.now() })}>
                      <Pencil /> Edit
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => navigate(`/scenarios?requirement=${r.id}`)}>
                      <ListChecks /> Generate scenarios
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      variant="destructive"
                      onSelect={() =>
                        del.mutate(r.id, {
                          onSuccess: () =>
                            toast.success(`${r.key} deleted, its test case links removed`),
                        })
                      }
                    >
                      <Trash2 /> Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            )
          })}
        </ul>
      )}
      {compact && <div>{addButton}</div>}
      {!compact && <div className="order-first flex justify-end">{addButton}</div>}
      {editing && (
        <RequirementDialog
          key={editing.n}
          initial={editing.draft}
          open
          onOpenChange={(o) => !o && setEditing(null)}
        />
      )}
    </div>
  )
}
