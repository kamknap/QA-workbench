import { Lock } from "lucide-react"
import { useI18n } from "@/app/providers/language"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

export function ConfidentialBadge() {
  const { t } = useI18n()
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          tabIndex={0}
          data-testid="confidential-badge"
          className="inline-flex items-center gap-1 rounded-md border border-warn/40 bg-warn/10 px-1.5 py-0.5 text-[11px] font-medium text-warn"
        >
          <Lock className="size-3" aria-hidden />
          {t("common.confidential")}
        </span>
      </TooltipTrigger>
      <TooltipContent>{t("confidential.badgeHint")}</TooltipContent>
    </Tooltip>
  )
}
