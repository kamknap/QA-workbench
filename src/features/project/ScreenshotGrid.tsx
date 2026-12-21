import { ImagePlus, Loader2, Trash2 } from "lucide-react"
import { useRef, useState } from "react"
import { toast } from "sonner"
import { useI18n } from "@/app/providers/language"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { ACCEPTED_TYPES, isAcceptedImage, prepareScreenshot } from "@/lib/image"
import { useAssets, useDeleteAsset, useUpdateAssetCaption, useUploadAsset } from "@/lib/queries"

/** File name without extension, used as the first caption. */
const baseName = (name: string) => name.replace(/\.[^.]+$/, "")

export function ScreenshotGrid({ projectId }: { projectId: string }) {
  const { data: assets, isLoading } = useAssets(projectId)
  const del = useDeleteAsset(projectId)
  const upload = useUploadAsset(projectId)
  const caption = useUpdateAssetCaption(projectId)
  const input = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(0)
  const { t } = useI18n()

  const onFiles = async (files: FileList | null) => {
    const list = Array.from(files ?? [])
    if (input.current) input.current.value = ""
    setUploading(list.length)
    for (const file of list) {
      try {
        if (!isAcceptedImage(file)) {
          toast.error(t("shots.notImage", { name: file.name }))
          continue
        }
        const blob = await prepareScreenshot(file)
        await upload.mutateAsync({ file: blob, caption: baseName(file.name) })
        toast.success(t("shots.uploaded"))
      } catch (e) {
        toast.error(
          t("shots.uploadFailed", { name: file.name, error: e instanceof Error ? e.message : "" }),
        )
      } finally {
        setUploading((n) => n - 1)
      }
    }
  }

  return (
    <div className="grid gap-3">
      <ul
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3"
        data-testid="screenshot-grid"
      >
        {isLoading &&
          Array.from({ length: 2 }, (_, i) => (
            <li key={i}>
              <Skeleton className="aspect-[16/10] w-full" />
            </li>
          ))}
        {assets?.map((a) => (
          <li
            key={a.id}
            className="group overflow-hidden rounded-xl bg-field ring-1 ring-input"
            data-testid="screenshot"
          >
            <div className="relative">
              <img
                src={a.url}
                alt={a.caption}
                className="aspect-[16/10] w-full bg-muted object-cover"
                loading="lazy"
              />
              <Button
                variant="secondary"
                size="icon-sm"
                aria-label={t("shots.deleteOne", { caption: a.caption })}
                className="absolute top-1.5 right-1.5 opacity-90 shadow-sm md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100"
                disabled={del.isPending}
                onClick={() =>
                  del.mutate(a, {
                    onSuccess: () => toast.success(t("shots.deleted")),
                    onError: (e) => toast.error(t("common.errorWith", { error: e.message })),
                  })
                }
                data-testid="delete-screenshot"
              >
                <Trash2 />
              </Button>
            </div>
            <Input
              aria-label={t("shots.caption")}
              defaultValue={a.caption}
              onBlur={(e) => {
                const value = e.target.value.trim()
                if (value === a.caption) return
                caption.mutate(
                  { id: a.id, caption: value },
                  {
                    onSuccess: () => toast.success(t("shots.captionSaved")),
                    onError: (err) => toast.error(t("common.errorWith", { error: err.message })),
                  },
                )
              }}
              className="h-8 rounded-none border-0 border-t text-sm shadow-none focus-visible:ring-0"
              data-testid="screenshot-caption"
            />
          </li>
        ))}
        <li>
          <button
            type="button"
            onClick={() => input.current?.click()}
            disabled={uploading > 0}
            className="flex min-h-32 w-full flex-col px-3 py-4 items-center justify-center gap-1.5 rounded-xl border border-dashed border-control text-sm text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground disabled:opacity-70"
            data-testid="upload-screenshot"
          >
            {uploading > 0 ? (
              <>
                <Loader2 className="size-5 animate-spin" aria-hidden />
                <span role="status">{t("shots.uploading", { count: uploading })}</span>
              </>
            ) : (
              <>
                <ImagePlus className="size-5" aria-hidden />
                {t("shots.add")}
                <span className="text-[12px]">{t("shots.formats")}</span>
              </>
            )}
          </button>
          <input
            ref={input}
            type="file"
            accept={ACCEPTED_TYPES.join(",")}
            multiple
            hidden
            onChange={(e) => void onFiles(e.target.files)}
            aria-label={t("shots.add")}
            data-testid="screenshot-input"
          />
        </li>
      </ul>
    </div>
  )
}
