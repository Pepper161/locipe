import { GoogleGenAI } from '@google/genai'
import sharp from 'sharp'

import { prisma } from '../prisma'
import { uploadRecipeImage } from '../storage/blob'
import { getRecipeImageRateLimitWindowMs } from '../image-generation-guard'

type Params = { recipeId: number | string; forcePending?: boolean }

type ImagenResult = { buffer: Buffer | null; error?: string }

type ImagenGeneratedImage = { image?: { imageBytes?: string } }
type ImagenContentPart = {
  inlineData?: { data?: string }
  inline_data?: { data?: string }
  text?: string
}
type ImagenCandidate = {
  content?: { parts?: ImagenContentPart[] }
  parts?: ImagenContentPart[]
}
type ImagenResponse = {
  generatedImages?: ImagenGeneratedImage[]
  response?: { candidates?: ImagenCandidate[] }
  candidates?: ImagenCandidate[]
}

function isGeminiImageModel(modelId: string) {
  return /^gemini/i.test(modelId)
}

const DEFAULT_IMAGEN_MODEL = process.env.IMAGEN_MODEL ?? 'gemini-2.5-flash-image'
const FALLBACK_IMAGEN_MODEL = process.env.IMAGEN_FALLBACK_MODEL ?? null

const IMAGE_STATUS_READY = 'READY' as const
const IMAGE_STATUS_PENDING = 'PENDING' as const
const IMAGE_STATUS_FAILED = 'FAILED' as const

function buildPrompt(name: string, region?: string | null, basePrompt?: string | null) {
  if (basePrompt) return basePrompt
  const suffix = region ? `, ${region} style` : ''
  return `Appetizing plated photo of ${name}${suffix}, 45-degree angle, clean background, soft natural light, high resolution, professional food styling`
}

async function markFailure(recipeId: number, error: string) {
  await prisma.recipe.update({
    where: { id: recipeId },
    data: {
      imageStatus: IMAGE_STATUS_FAILED,
      imageError: error.slice(0, 500),
      imageGeneratedAt: null,
    },
  })
}

function extractImageBytes(response: ImagenResponse | null | undefined): string | null {
  const images = response?.generatedImages
  if (Array.isArray(images) && images[0]?.image?.imageBytes) {
    return images[0].image.imageBytes
  }
  const candidates = response?.response?.candidates ?? response?.candidates ?? []
  for (const candidate of candidates) {
    const parts = candidate?.content?.parts ?? candidate?.parts ?? []
    for (const part of parts) {
      const data = part?.inlineData?.data ?? part?.inline_data?.data
      if (data) return data
    }
  }
  return null
}

async function tryGenerateWithModel(
  modelId: string,
  prompt: string,
  apiKey: string
): Promise<ImagenResult> {
  try {
    const client = new GoogleGenAI({ apiKey })
    let response: ImagenResponse

    if (isGeminiImageModel(modelId)) {
      response = (await client.models.generateContent({
        model: modelId,
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
      })) as ImagenResponse
    } else {
      response = (await client.models.generateImages({
        model: modelId,
        prompt,
        config: { numberOfImages: 1, aspectRatio: '1:1' },
      })) as ImagenResponse
    }

    const base64 = extractImageBytes(response)
    if (base64) {
      return { buffer: Buffer.from(base64, 'base64') }
    }

    return { buffer: null, error: 'No image bytes returned from Imagen API' }
  } catch (error: unknown) {
    const message =
      error instanceof Error
        ? error.message
        : typeof error === 'string'
          ? error
          : 'Image generation failed'
    return { buffer: null, error: message }
  }
}

async function optimizeGeneratedImage(buffer: Buffer) {
  return sharp(buffer)
    .rotate()
    .resize({ width: 1280, height: 1280, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 72, effort: 4 })
    .toBuffer()
}

export async function generateRecipeImage({ recipeId, forcePending }: Params) {
  const id = Number(recipeId)
  if (!Number.isFinite(id)) return null

  const recipe = await prisma.recipe.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      region: true,
      imageUrl: true,
      imagePrompt: true,
      imageStatus: true,
      imageRequestedAt: true,
    },
  })

  if (!recipe) return null
  if (recipe.imageUrl || recipe.imageStatus === IMAGE_STATUS_READY) {
    return recipe
  }
  if (recipe.imageStatus === IMAGE_STATUS_PENDING && !forcePending) {
    return recipe
  }

  if (!forcePending) {
    const rateLimitThreshold = new Date(
      Date.now() - getRecipeImageRateLimitWindowMs()
    )
    const claimed = await prisma.recipe.updateMany({
      where: {
        id,
        imageUrl: null,
        imageStatus: { in: ['NONE', IMAGE_STATUS_FAILED] },
        OR: [
          { imageRequestedAt: null },
          { imageRequestedAt: { lt: rateLimitThreshold } },
        ],
      },
      data: {
        imageStatus: IMAGE_STATUS_PENDING,
        imageError: null,
        imageGeneratedAt: null,
        imageRequestedAt: new Date(),
        imageRequestCount: { increment: 1 },
      },
    })

    if (claimed.count !== 1) {
      return prisma.recipe.findUnique({
        where: { id },
        select: {
          id: true,
          imageUrl: true,
          imageStatus: true,
          imageError: true,
          imageGeneratedAt: true,
        },
      })
    }
  }

  const apiKey =
    process.env.IMAGEN_API_KEY?.trim() ||
    process.env.GOOGLE_GEMINI_API_KEY?.trim()
  if (!apiKey) {
    await markFailure(id, 'Imagen API key is missing')
    return null
  }

  const prompt = buildPrompt(recipe.name, recipe.region, recipe.imagePrompt)

  if (forcePending) {
    await prisma.recipe.update({
      where: { id },
      data: {
        imageStatus: IMAGE_STATUS_PENDING,
        imageError: null,
        imageGeneratedAt: null,
      },
    })
  }

  let result = await tryGenerateWithModel(DEFAULT_IMAGEN_MODEL, prompt, apiKey)
  if (
    !result.buffer &&
    result.error &&
    FALLBACK_IMAGEN_MODEL &&
    /not found|invalid|404/i.test(result.error)
  ) {
    result = await tryGenerateWithModel(FALLBACK_IMAGEN_MODEL, prompt, apiKey)
  }

  if (!result.buffer) {
    await markFailure(id, result.error ?? 'Image generation failed')
    return null
  }

  try {
    const optimizedBuffer = await optimizeGeneratedImage(result.buffer)
    const blobUrl = await uploadRecipeImage(
      optimizedBuffer,
      `recipe-${id}-${Date.now()}.webp`,
      { contentType: 'image/webp' }
    )

    return prisma.recipe.update({
      where: { id },
      data: {
        imageUrl: blobUrl,
        imageStatus: IMAGE_STATUS_READY,
        imageGeneratedAt: new Date(),
        imageError: null,
      },
      select: {
        id: true,
        imageUrl: true,
        imageStatus: true,
        imageError: true,
        imageGeneratedAt: true,
      },
    })
  } catch (error: unknown) {
    const message =
      error instanceof Error
        ? error.message
        : typeof error === 'string'
          ? error
          : 'Failed to upload generated image (Vercel Blob)'
    await markFailure(id, message)
    return null
  }
}
