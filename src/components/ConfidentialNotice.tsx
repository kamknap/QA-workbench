import { Lock } from "lucide-react"
import { useActiveProject } from "@/app/providers/active-project"
import { useI18n } from "@/app/providers/language"

export function ConfidentialNotice() {
  const { project } = useActiveProject()
  const { t } = useI18n()
  if (!project?.isConfidential) return null
  return (
    <div
      role="note"
      data-testid="confidential-notice"
      className="flex items-start gap-2 rounded-xl bg-note px-3.5 py-3 text-sm"
    >
      <Lock className="mt-0.5 size-3.5 shrink-0 text-warn" aria-hidden />
      <p>{t("confidential.reason")}</p>
    </div>
  )
}
