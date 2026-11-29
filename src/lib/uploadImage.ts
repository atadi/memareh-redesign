import { createClient } from './supabase/client'
import {
  processImageForUpload,
  FEATURED_IMAGE_MAX_DIMENSION,
  CONTENT_IMAGE_MAX_DIMENSION,
} from './image-processing'

const supabase = createClient()

// Uploaded image objects get unique, timestamped names and are never
// overwritten (`upsert: false`), so their URLs are immutable — they can be
// cached by browsers for a year. (Videos keep the conservative default.)
const IMMUTABLE_IMAGE_CACHE_CONTROL = '31536000'
const VIDEO_CACHE_CONTROL = '3600'

async function uploadImage(
  file: File,
  pathPrefix: string,
  options: {
    maxSizeMB: number
    acceptVideo: boolean
    maxDimension?: number
    cacheControl: string
  }
): Promise<{ url: string | null; error: string | null }> {
  try {
    if (!options.acceptVideo && !file.type.startsWith('image/')) {
      return { url: null, error: 'فایل باید از نوع تصویر باشد' }
    }

    const maxBytes = options.maxSizeMB * 1024 * 1024
    if (file.size > maxBytes) {
      return { url: null, error: `حجم فایل نباید بیشتر از ${options.maxSizeMB} مگابایت باشد` }
    }

    let uploadFile = file
    if (options.maxDimension) {
      const processed = await processImageForUpload(file, {
        maxDimension: options.maxDimension,
      })
      uploadFile = processed.file
    }

    const fileExt = uploadFile.name.split('.').pop()
    const fileName = `${Date.now()}-${Math.random().toString(36).substring(2)}.${fileExt}`
    const filePath = `${pathPrefix}/${fileName}`

    const { error: uploadError } = await supabase.storage
      .from('article-images')
      .upload(filePath, uploadFile, {
        cacheControl: options.cacheControl,
        upsert: false,
      })

    if (uploadError) {
      return { url: null, error: `خطا در آپلود: ${uploadError.message}` }
    }

    const { data: { publicUrl } } = supabase.storage
      .from('article-images')
      .getPublicUrl(filePath)

    return { url: publicUrl, error: null }
  } catch (error) {
    return { url: null, error: 'خطای غیرمنتظره در آپلود' }
  }
}

export async function uploadFeaturedImage(file: File): Promise<{ url: string | null; error: string | null }> {
  return uploadImage(file, 'featured', {
    maxSizeMB: 5,
    acceptVideo: false,
    maxDimension: FEATURED_IMAGE_MAX_DIMENSION,
    cacheControl: IMMUTABLE_IMAGE_CACHE_CONTROL,
  })
}

export async function uploadContentImage(file: File): Promise<{ url: string | null; error: string | null }> {
  return uploadImage(file, 'content', {
    maxSizeMB: 10,
    acceptVideo: false,
    maxDimension: CONTENT_IMAGE_MAX_DIMENSION,
    cacheControl: IMMUTABLE_IMAGE_CACHE_CONTROL,
  })
}

export async function uploadVideoFile(file: File): Promise<{ url: string | null; error: string | null }> {
  return uploadImage(file, 'videos', {
    maxSizeMB: 50,
    acceptVideo: true,
    cacheControl: VIDEO_CACHE_CONTROL,
  })
}

export async function deleteStorageFile(url: string): Promise<boolean> {
  try {
    const urlParts = url.split('/article-images/')
    if (urlParts.length < 2) return false

    const filePath = urlParts[1]

    const { error } = await supabase.storage
      .from('article-images')
      .remove([filePath])

    if (error) return false
    return true
  } catch {
    return false
  }
}