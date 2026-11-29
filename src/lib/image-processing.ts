// Client-side image resize/compression for CMS uploads (Phase 5).
//
// Uploads used to ship the ORIGINAL file straight to Storage, so a 4000px
// phone photo landed in articles unchanged and the page paid for megabytes it
// never displayed. We downscale to a sane max dimension and prefer WebP only
// when it is meaningfully smaller — never upscaling, never corrupting
// animated/unsupported formats.

export interface ProcessedImageResult {
  file: File
  width: number
  height: number
  /** true when the file was resized/re-encoded, false when passed through. */
  processed: boolean
}

export interface ProcessImageOptions {
  /** Maximum long-edge dimension in pixels. No upscaling is applied. */
  maxDimension: number
  /** WebP/JPEG encoder quality (0..1). */
  quality?: number
  /** Files smaller than this are passed through untouched. Default 200 KB. */
  minBytes?: number
}

export const FEATURED_IMAGE_MAX_DIMENSION = 1600
export const CONTENT_IMAGE_MAX_DIMENSION = 1200

/** Formats that must NOT be re-encoded: loss of animation or vector data. */
const SKIP_MIME_PREFIXES = ['image/gif', 'image/svg', 'image/apng']

/** Compute target dimensions within maxDimension, never upscaling. */
export function computeTargetDimensions(
  width: number,
  height: number,
  maxDimension: number,
): { width: number; height: number } {
  if (!width || !height || width <= 0 || height <= 0) {
    return { width, height }
  }
  const longest = Math.max(width, height)
  if (longest <= maxDimension) return { width, height }
  const scale = maxDimension / longest
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

export function shouldSkipProcessing(
  mimeType: string,
  sizeBytes: number,
  minBytes: number,
): boolean {
  if (!mimeType.startsWith('image/')) return true
  if (SKIP_MIME_PREFIXES.some((p) => mimeType.startsWith(p))) return true
  return sizeBytes <= minBytes
}

/**
 * Downscale + re-encode a raster image for upload.
 *
 * Orientation is normalized by `createImageBitmap` (`from-image`), so EXIF
 * rotation survives. WebP is chosen only when it is at least ~5% smaller than
 * the original — otherwise the untouched original uploads, guaranteeing we
 * never trade bytes or quality for nothing.
 */
export async function processImageForUpload(
  file: File,
  options: ProcessImageOptions,
): Promise<ProcessedImageResult> {
  const minBytes = options.minBytes ?? 200 * 1024

  if (shouldSkipProcessing(file.type, file.size, minBytes)) {
    return { file, width: 0, height: 0, processed: false }
  }

  if (typeof createImageBitmap !== 'function') {
    return { file, width: 0, height: 0, processed: false }
  }

  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    // Undecodable in this browser: upload the original rather than corrupt it.
    return { file, width: 0, height: 0, processed: false }
  }

  try {
    const { width, height } = computeTargetDimensions(
      bitmap.width,
      bitmap.height,
      options.maxDimension,
    )
    const needsResize = width !== bitmap.width || height !== bitmap.height

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return { file, width: 0, height: 0, processed: false }
    ctx.drawImage(bitmap, 0, 0, width, height)

    const quality = options.quality ?? 0.82
    const webpBlob = await canvasToBlob(canvas, 'image/webp', quality)

    // Re-encode only when it is meaningfully smaller than the original.
    if (webpBlob && webpBlob.size < file.size * 0.95) {
      const out = new File([webpBlob], replaceExtension(file.name, 'webp'), {
        type: 'image/webp',
      })
      return { file: out, width, height, processed: true }
    }

    // WebP was not a win. Resizing alone still helps — encode to JPEG for
    // opaque raster sources; keep the original when nothing changed.
    if (!needsResize) {
      return { file, width, height, processed: false }
    }
    const jpegBlob = await canvasToBlob(canvas, 'image/jpeg', Math.min(0.92, quality + 0.08))
    if (jpegBlob && jpegBlob.size < file.size) {
      const out = new File([jpegBlob], replaceExtension(file.name, 'jpg'), {
        type: 'image/jpeg',
      })
      return { file: out, width, height, processed: true }
    }
    return { file, width, height, processed: false }
  } finally {
    bitmap.close?.()
  }
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), type, quality)
    } catch {
      resolve(null)
    }
  })
}

function replaceExtension(name: string, ext: string): string {
  const dot = name.lastIndexOf('.')
  const base = dot > 0 ? name.slice(0, dot) : name
  return `${base}.${ext}`
}
