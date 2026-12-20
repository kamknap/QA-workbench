import { useI18n } from "@/app/providers/language"
import { Check, Copy } from "lucide-react"
import { useState, type ComponentProps } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"

export function CopyButton({
  getText,
  label,
  ...props
}: { getText: () => string; label: string } & Omit<ComponentProps<typeof Button>, "onClick">) {
  const [done, setDone] = useState(false)
  const { t } = useI18n()
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(getText())
          setDone(true)
          toast.success(t("copy.done"))
          setTimeout(() => setDone(false), 1500)
        } catch {
          toast.error(t("copy.unavailable"))
        }
      }}
      {...props}
    >
      {done ? <Check aria-hidden /> : <Copy aria-hidden />}
      {label}
    </Button>
  )
}
