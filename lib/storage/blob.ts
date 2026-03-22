import { put } from '@vercel/blob'

const FALLBACK_PLACEHOLDER =
  'https://placehold.co/1024x768.png?text=Recipe+Image+Placeholder'

type UploadImageOptions = {
  contentType?: string
}

export async function uploadRecipeImage(
  imageBuffer: Buffer,
  filename: string,
  options: UploadImageOptions = {}
): Promise<string> {
  const token = process.env.BLOB_READ_WRITE_TOKEN

  if (!token) {
    console.warn(
      '[blob] BLOB_READ_WRITE_TOKEN is missing. Returning placeholder URL.'
    )
    return FALLBACK_PLACEHOLDER
  }

  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_')

  const blob = await put(safeName, imageBuffer, {
    access: 'public',
    token,
    contentType: options.contentType ?? 'image/png',
  })

  return blob.url
}
