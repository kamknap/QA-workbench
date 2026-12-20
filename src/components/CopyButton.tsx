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
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(getText())
          setDone(true)
          toast.success("Copied to clipboard")
          setTimeout(() => setDone(false), 1500)
        } catch {
          toast.error("Clipboard is not available in this browser")
        }
      }}
      {...props}
    >
      {done ? <Check aria-hidden /> : <Copy aria-hidden />}
      {label}
    </Button>
  )
}
