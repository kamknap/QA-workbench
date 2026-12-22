import { useId } from "react"
import { useI18n, useOutputLanguage } from "@/app/providers/language"
import type { Lang } from "@/i18n/core"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

/**
 * Inline EN/PL choice for AI output, next to a Generate button. It writes the same
 * setting as Settings, so the choice sticks until changed here or there.
 */
export function OutputLanguagePicker() {
  const { t } = useI18n()
  const { lang, setSetting } = useOutputLanguage()
  const labelId = useId()
  return (
    <span className="inline-flex items-center gap-2 text-[12px] text-muted-foreground">
      <span id={labelId}>{t("br.outputLanguage")}</span>
      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        value={lang}
        onValueChange={(v) => v && setSetting(v as Lang)}
        aria-labelledby={labelId}
        data-testid="output-language"
      >
        <ToggleGroupItem
          value="en"
          lang="en"
          className="h-7 px-2.5 text-[12px]"
          aria-label={t("br.outputEn")}
        >
          EN
        </ToggleGroupItem>
        <ToggleGroupItem
          value="pl"
          lang="pl"
          className="h-7 px-2.5 text-[12px]"
          aria-label={t("br.outputPl")}
        >
          PL
        </ToggleGroupItem>
      </ToggleGroup>
    </span>
  )
}
