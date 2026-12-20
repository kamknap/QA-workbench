import { Construction } from "lucide-react"
import { EmptyState, PageHeader } from "@/components/ModuleLayout"
import type { NavItem } from "@/app/nav"

export function ComingSoonPage({ item }: { item: NavItem }) {
  const Icon = item.icon
  return (
    <div className="grid gap-4">
      <PageHeader title={item.label} />
      <EmptyState icon={<Icon />} title={`Coming in Stage ${item.stage}`} data-testid="coming-soon">
        This module is planned for a later stage. See the specification for its scope.
      </EmptyState>
    </div>
  )
}

export function NotFoundPage() {
  return (
    <EmptyState icon={<Construction />} title="Page not found" data-testid="not-found">
      The address does not match any page.
    </EmptyState>
  )
}
