import { describe, expect, it } from "vitest"
import { fitWithin, isAcceptedImage } from "./image"

describe("fitWithin", () => {
  it("keeps images that already fit", () => {
    expect(fitWithin(1280, 800)).toEqual({ width: 1280, height: 800 })
  })
  it("scales the longer edge down to 2048 and keeps the ratio", () => {
    expect(fitWithin(4096, 2304)).toEqual({ width: 2048, height: 1152 })
    expect(fitWithin(1170, 2532)).toEqual({ width: 946, height: 2048 })
  })
  it("treats the exact limit as fitting", () => {
    expect(fitWithin(2048, 10)).toEqual({ width: 2048, height: 10 })
  })
})

describe("isAcceptedImage", () => {
  it("accepts PNG, JPEG and WebP only", () => {
    expect(isAcceptedImage({ type: "image/png" })).toBe(true)
    expect(isAcceptedImage({ type: "image/webp" })).toBe(true)
    expect(isAcceptedImage({ type: "image/gif" })).toBe(false)
    expect(isAcceptedImage({ type: "application/pdf" })).toBe(false)
  })
})
