import { describe, it, expect } from 'vitest'
import {
  computeTargetDimensions,
  shouldSkipProcessing,
} from '../src/lib/image-processing'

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
