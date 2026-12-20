import { useActiveProject } from "@/app/providers/active-project"
import { NoProjectState } from "@/components/NoProjectState"
import { useI18n } from "@/app/providers/language"
import { PageHeader } from "@/components/ModuleLayout"
import { RequirementList } from "./RequirementList"

export function RequirementsPage() {
  const { project, isLoading } = useActiveProject()
  const { t } = useI18n()
  if (!project) return isLoading ? null : <NoProjectState />
  return (
    <div className="grid max-w-4xl gap-4">
      <PageHeader title={t("req.pageTitle")} description={t("req.pageBody")} />
      <RequirementList projectId={project.id} />
    </div>
  )
}
