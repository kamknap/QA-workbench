import { Globe, Monitor, Smartphone } from "lucide-react"
import type { Platform } from "@/lib/schemas"
import { cn } from "@/lib/utils"

const icons = { web: Globe, desktop: Monitor, mobile: Smartphone }

export function PlatformIcon({ platform, className }: { platform: Platform; className?: string }) {
  const Icon = icons[platform]
  return <Icon className={cn("size-3.5 shrink-0 text-muted-foreground", className)} aria-hidden />
}
