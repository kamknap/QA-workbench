import { ImagePlus, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { useAssets, useDeleteAsset } from "@/lib/queries"

export function ScreenshotGrid({ projectId }: { projectId: string }) {
  const { data: assets, isLoading } = useAssets(projectId)
  const del = useDeleteAsset(projectId)

  return (
    <div className="grid gap-3">
      <ul
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3"
        data-testid="screenshot-grid"
      >
        {isLoading &&
          Array.from({ length: 3 }, (_, i) => (
            <li key={i}>
              <Skeleton className="aspect-[16/10] w-full" />
            </li>
          ))}
        {assets?.map((a) => (
          <li key={a.id} className="group overflow-hidden rounded-md border bg-background">
            <div className="relative">
              <img
                src={a.url}
                alt={a.caption}
                className="aspect-[16/10] w-full object-cover"
                loading="lazy"
              />
              <Button
                variant="secondary"
                size="icon-sm"
                aria-label={`Delete screenshot ${a.caption}`}
                className="absolute top-1.5 right-1.5 opacity-90 shadow-sm md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100"
                onClick={() =>
                  del.mutate(a.id, { onSuccess: () => toast.success("Screenshot deleted") })
                }
              >
                <Trash2 />
              </Button>
            </div>
            <Input
              aria-label="Caption"
              defaultValue={a.caption}
              className="h-8 rounded-none border-0 border-t text-[13px] shadow-none focus-visible:ring-0"
            />
          </li>
        ))}
        <li>
          <button
            type="button"
            onClick={() => toast.info("Upload works from Stage 1 (Supabase Storage).")}
            className="flex aspect-[16/10] w-full flex-col items-center justify-center gap-1.5 rounded-md border border-dashed text-[13px] text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
            data-testid="upload-screenshot"
          >
            <ImagePlus className="size-5" aria-hidden />
            Add screenshots
            <span className="text-[11px]">PNG or JPG, resized to max 4 MB</span>
          </button>
        </li>
      </ul>
    </div>
  )
}
