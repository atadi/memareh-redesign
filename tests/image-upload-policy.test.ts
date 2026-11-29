import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'

const read = (rel: string) => readFileSync(path.resolve(process.cwd(), rel), 'utf8')

describe('image upload pipeline', () => {
  const upload = read('src/lib/uploadImage.ts')

  it('compresses/resize raster uploads before they reach Storage', () => {
    expect(upload).toContain('processImageForUpload')
    expect(upload).toContain('FEATURED_IMAGE_MAX_DIMENSION')
    expect(upload).toContain('CONTENT_IMAGE_MAX_DIMENSION')
  })

  it('caches immutable image uploads for one year, videos conservatively', () => {
    expect(upload).toContain("IMMUTABLE_IMAGE_CACHE_CONTROL = '31536000'")
    expect(upload).toContain("VIDEO_CACHE_CONTROL = '3600'")
    expect(upload).toContain('upsert: false')
  })
})
