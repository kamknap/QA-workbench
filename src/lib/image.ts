/**
 * Client-side screenshot resizing (SPEC 2.1 step 5): images are scaled down to
 * MAX_EDGE on the longer side and re-encoded until they fit MAX_BYTES, so they
 * stay under the llm function's 4 MB per-image limit.
 */
export const MAX_EDGE = 2048
export const MAX_BYTES = 4 * 1024 * 1024
export const ACCEPTED_TYPES = ["image/png", "image/jpeg", "image/webp"] as const

/** Target size that keeps the aspect ratio and fits `maxEdge`; never upscales. */
export function fitWithin(width: number, height: number, maxEdge = MAX_EDGE) {
  const scale = Math.min(1, maxEdge / Math.max(width, height))
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

export const isAcceptedImage = (file: { type: string }) =>
  (ACCEPTED_TYPES as readonly string[]).includes(file.type)

function encode(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode failed"))), type, quality),
  )
}

/**
 * Returns the file unchanged when it already fits, otherwise a resized WebP
 * (falling back to JPEG where the browser cannot encode WebP).
 */
export async function prepareScreenshot(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const target = fitWithin(bitmap.width, bitmap.height)
  if (file.size <= MAX_BYTES && target.width === bitmap.width && target.height === bitmap.height) {
    bitmap.close()
    return file
  }
  const canvas = document.createElement("canvas")
  canvas.width = target.width
  canvas.height = target.height
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, target.width, target.height)
  bitmap.close()
  for (const quality of [0.9, 0.8, 0.65, 0.5]) {
    let blob = await encode(canvas, "image/webp", quality)
    if (blob.type !== "image/webp") blob = await encode(canvas, "image/jpeg", quality)
    if (blob.size <= MAX_BYTES) return blob
  }
  throw new Error("image too large after resizing")
}
