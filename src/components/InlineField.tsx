import type { ComponentProps } from "react"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"

/** Edited in place: reads as text of the document, shows its field on hover and focus. */
export const INLINE =
  "-mx-2.5 w-[calc(100%+1.25rem)] max-w-none rounded-[9px] border-transparent bg-transparent px-2.5 hover:bg-accent focus-visible:bg-field dark:bg-transparent"

/**
 * An inline text field that grows with its content. `singleLine` still wraps long text,
 * but keeps line breaks out of the value.
 */
export function InlineField({
  singleLine,
  className,
  onChange,
  onKeyDown,
  ...props
}: Omit<ComponentProps<typeof Textarea>, "onChange"> & {
  singleLine?: boolean
  onChange: (value: string) => void
}) {
  return (
    <Textarea
      rows={1}
      className={cn(INLINE, "min-h-0 resize-none py-1.5", className)}
      onChange={(e) =>
        onChange(singleLine ? e.target.value.replace(/\s*\n\s*/g, " ") : e.target.value)
      }
      onKeyDown={(e) => {
        if (singleLine && e.key === "Enter") e.preventDefault()
        onKeyDown?.(e)
      }}
      {...props}
    />
  )
}
