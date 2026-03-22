const TRUE_VALUES = new Set(['1', 'true', 'yes', 'on'])

export type ImageTransformOptions = {
  width?: number
  quality?: number
}

function parseBooleanFlag(value?: string | null) {
  if (!value) return false
  return TRUE_VALUES.has(value.trim().toLowerCase())
}

export function areImagesDisabled() {
  return parseBooleanFlag(
    process.env.NEXT_PUBLIC_DISABLE_IMAGES ?? process.env.DISABLE_IMAGES ?? 'false'
  )
}

export function isRemoteImageUrl(url?: string | null) {
  return !!url && /^https?:\/\//i.test(url)
}

export function isVercelBlobUrl(url?: string | null) {
  if (!url || !isRemoteImageUrl(url)) return false

  try {
    const parsed = new URL(url)
    return parsed.hostname.endsWith('.public.blob.vercel-storage.com')
  } catch {
    return false
  }
}

export function isSupabaseStorageUrl(url?: string | null) {
  if (!url || !isRemoteImageUrl(url)) return false

  try {
    const parsed = new URL(url)
    const isSupabaseHost =
      parsed.hostname.endsWith('supabase.co') ||
      parsed.hostname.endsWith('supabase.net')

    return isSupabaseHost && parsed.pathname.includes('/storage/v1/object/')
  } catch {
    return false
  }
}

export function optimizeImageUrl(
  url?: string | null,
  options: ImageTransformOptions = {}
) {
  if (!url) return null
  if (!isRemoteImageUrl(url)) return url

  const width = options.width
  const quality = options.quality

  if (!isSupabaseStorageUrl(url)) {
    return url
  }

  try {
    const parsed = new URL(url)

    if (typeof width === 'number' && Number.isFinite(width) && width > 0) {
      parsed.searchParams.set('width', String(Math.round(width)))
    }

    if (typeof quality === 'number' && Number.isFinite(quality) && quality > 0) {
      parsed.searchParams.set('quality', String(Math.round(quality)))
    }

    return parsed.toString()
  } catch {
    return url
  }
}
