import { useI18n } from "@/app/providers/language"
import { Sparkles } from "lucide-react"
import type { ComponentProps } from "react"
import { useActiveProject } from "@/app/providers/active-project"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

/** Any button that triggers an LLM call. Disabled with an explanation for confidential projects (SPEC 4.4). */
export function AiActionButton({ children, disabled, ...props }: ComponentProps<typeof Button>) {
  const { project } = useActiveProject()
  const blocked = !!project?.isConfidential
  const { t } = useI18n()
  const button = (
    <Button disabled={disabled || blocked} {...props}>
      <Sparkles aria-hidden />
      {children}
    </Button>
  )
  if (!blocked) return button
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} className="inline-flex" data-testid="ai-blocked">
          {button}
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-64">{t("confidential.reason")}</TooltipContent>
    </Tooltip>
  )
}
