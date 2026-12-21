import { useI18n } from "@/app/providers/language"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

/** EN/PL switch for the whole interface (SPEC 4.3). */
export function LanguageToggle() {
  const { lang, setLang, t } = useI18n()
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div>
          <ToggleGroup
            type="single"
            size="sm"
            variant="outline"
            value={lang}
            onValueChange={(v) => v && setLang(v as "en" | "pl")}
            aria-label={t("top.language")}
            data-testid="language-toggle"
          >
            <ToggleGroupItem
              value="en"
              lang="en"
              aria-label="English"
              className="px-2 font-mono text-[12px]"
            >
              EN
            </ToggleGroupItem>
            <ToggleGroupItem
              value="pl"
              lang="pl"
              aria-label="Polski"
              className="px-2 font-mono text-[12px]"
            >
              PL
            </ToggleGroupItem>
          </ToggleGroup>
        </div>
      </TooltipTrigger>
      <TooltipContent className="max-w-64">{t("top.languageHint")}</TooltipContent>
    </Tooltip>
  )
}
