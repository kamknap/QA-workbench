import { Construction } from "lucide-react"
import type { NavItem } from "@/app/nav"
import { useI18n } from "@/app/providers/language"
import { EmptyState, PageHeader } from "@/components/ModuleLayout"

export function ComingSoonPage({ item }: { item: NavItem }) {
  const { t } = useI18n()
  const Icon = item.icon
  return (
    <div className="grid gap-4">
      <PageHeader title={t(item.labelKey)} />
      <EmptyState
        icon={<Icon />}
        title={t("nav.comingIn", { n: item.stage ?? "" })}
        data-testid="coming-soon"
      >
        {t("placeholder.body")}
      </EmptyState>
    </div>
  )
}

export function NotFoundPage() {
  const { t } = useI18n()
  return (
    <EmptyState icon={<Construction />} title={t("notFound.title")} data-testid="not-found">
      {t("notFound.body")}
    </EmptyState>
  )
}
