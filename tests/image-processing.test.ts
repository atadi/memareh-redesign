import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import {
  computeTargetDimensions,
  shouldSkipProcessing,
  hasTransparency,
  mayContainAlpha,
} from '../src/lib/image-processing'

const read = (rel: string) => readFileSync(rel, 'utf8')

function imageData(alphaValues: number[]): { data: Uint8ClampedArray } {
  // RGBA rows: [r, g, b, alpha] per pixel.
  const data = new Uint8ClampedArray(alphaValues.length * 4)
  alphaValues.forEach((alpha, i) => {
    data[i * 4 + 3] = alpha
  })
  return { data }
}

describe('computeTargetDimensions', () => {
  it('never upscales', () => {
    expect(computeTargetDimensions(800, 600, 1600)).toEqual({ width: 800, height: 600 })
    expect(computeTargetDimensions(1200, 900, 1200)).toEqual({ width: 1200, height: 900 })
  })

  it('fits the longest edge to the max dimension and preserves aspect ratio', () => {
    expect(computeTargetDimensions(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 })
    expect(computeTargetDimensions(3000, 4000, 1200)).toEqual({ width: 900, height: 1200 })
  })

  it('degrades safely on invalid input', () => {
    expect(computeTargetDimensions(0, 0, 1600)).toEqual({ width: 0, height: 0 })
  })
})

describe('shouldSkipProcessing', () => {
  it('skips non-raster and animated/unsupported formats', () => {
    expect(shouldSkipProcessing('image/gif', 5_000_000, 200_000)).toBe(true)
    expect(shouldSkipProcessing('image/svg+xml', 900_000, 200_000)).toBe(true)
    expect(shouldSkipProcessing('image/apng', 900_000, 200_000)).toBe(true)
    expect(shouldSkipProcessing('application/pdf', 900_000, 200_000)).toBe(true)
  })

  it('skips files already small enough', () => {
    expect(shouldSkipProcessing('image/jpeg', 100_000, 200_000)).toBe(true)
  })

  it('processes large raster images', () => {
    expect(shouldSkipProcessing('image/jpeg', 3_000_000, 200_000)).toBe(false)
    expect(shouldSkipProcessing('image/png', 3_000_000, 200_000)).toBe(false)
    expect(shouldSkipProcessing('image/webp', 3_000_000, 200_000)).toBe(false)
  })
})

describe('transparency safety (JPEG fallback must never flatten alpha)', () => {
  it('detects any alpha value below 255 as transparent', () => {
    expect(hasTransparency(imageData([255, 255, 255]))).toBe(false)
    expect(hasTransparency(imageData([254]))).toBe(true)
    expect(hasTransparency(imageData([0]))).toBe(true)
    expect(hasTransparency(imageData([]))).toBe(false)
  })

  it('treats only alpha-capable formats as potentially transparent', () => {
    expect(mayContainAlpha('image/png')).toBe(true)
    expect(mayContainAlpha('image/webp')).toBe(true)
    expect(mayContainAlpha('image/avif')).toBe(true)
    // JPEG has no alpha channel: opaque by construction.
    expect(mayContainAlpha('image/jpeg')).toBe(false)
  })

  it('never encodes a transparent source to JPEG (source-scan guard)', () => {
    const src = read('src/lib/image-processing.ts')
    // The JPEG fallback must be gated behind an established-opaque check.
    expect(src).toMatch(/isOpaque[\s\S]{0,1500}image\/jpeg/)
    expect(src).not.toMatch(/image\/jpeg[\s\S]{0,200}hasTransparency/)
  })
})
