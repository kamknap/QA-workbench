import { useActiveProject } from "@/app/providers/active-project"
import { PageHeader } from "@/components/ModuleLayout"
import { RequirementList } from "./RequirementList"

export function RequirementsPage() {
  const { project } = useActiveProject()
  if (!project) return null
  return (
    <div className="grid max-w-4xl gap-4">
      <PageHeader
        title="Requirements"
        description="User stories and requirements of this project. Scenarios, Coverage and later modules use them."
      />
      <RequirementList projectId={project.id} />
    </div>
  )
}
