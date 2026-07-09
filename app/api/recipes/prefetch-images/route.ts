import { NextRequest, NextResponse, after } from 'next/server'
import { revalidatePath, revalidateTag } from 'next/cache'

import { generateRecipeImage } from '@/lib/ai/generateRecipeImage'
import {
  authenticateImageGenerationRequest,
  logImageGenerationEvent,
} from '@/lib/image-generation-guard'
import { areImagesDisabled } from '@/lib/image-delivery'
import { prisma } from '@/lib/prisma'

export const runtime = 'nodejs'

type PrefetchPayload = {
  recipeIds?: number[]
  generationRequestId?: number | null
}

const IMAGE_STATUS_NONE = 'NONE' as const
const IMAGE_STATUS_FAILED = 'FAILED' as const
const IMAGE_STATUS_PENDING = 'PENDING' as const

function revalidateRecipeDetail(recipeId: number) {
  revalidateTag('recipe-detail', 'max')
  revalidatePath(`/en/recipes/${recipeId}`)
  revalidatePath(`/ja/recipes/${recipeId}`)
}

export async function POST(request: NextRequest) {
  const startedAt = Date.now()
  const auth = authenticateImageGenerationRequest(request)
  if (!auth.ok) {
    logImageGenerationEvent({
      route: request.nextUrl.pathname,
      method: request.method,
      recipeId: null,
      userId: null,
      imageStatus: null,
      action: 'unauthorized',
      durationMs: Date.now() - startedAt,
      result: auth.result,
    })
    return NextResponse.json(
      { error: 'Authentication is required to prefetch recipe images' },
      { status: auth.status }
    )
  }

  try {
    if (areImagesDisabled()) {
      return NextResponse.json({ scheduled: [], skipped: [], disabled: true })
    }

    const payload = (await request.json()) as PrefetchPayload
    const ids = Array.isArray(payload?.recipeIds)
      ? payload.recipeIds.filter((id) => Number.isFinite(id))
      : []

    if (ids.length === 0) {
      return NextResponse.json({ scheduled: [], skipped: [] })
    }

    const limited = ids.slice(0, 4)
    const scheduled: number[] = []
    const skipped: number[] = []

    for (const recipeId of limited) {
      const updated = await prisma.recipe.updateMany({
        where: {
          id: recipeId,
          imageUrl: null,
          imageStatus: { in: [IMAGE_STATUS_NONE, IMAGE_STATUS_FAILED] },
        },
        data: {
          imageStatus: IMAGE_STATUS_PENDING,
          imageError: null,
          imageGeneratedAt: null,
          imageRequestedAt: new Date(),
          imageRequestCount: { increment: 1 },
        },
      })

      if (updated.count === 1) {
        scheduled.push(recipeId)
        revalidateRecipeDetail(recipeId)
      } else {
        skipped.push(recipeId)
      }
    }

    if (scheduled.length > 0) {
      after(async () => {
        for (const recipeId of scheduled) {
          try {
            const updated = await generateRecipeImage({ recipeId, forcePending: true })
            revalidateRecipeDetail(recipeId)
            logImageGenerationEvent({
              route: request.nextUrl.pathname,
              method: request.method,
              recipeId,
              userId: auth.userId,
              imageStatus: updated?.imageStatus ?? 'FAILED',
              action:
                updated?.imageStatus === 'READY'
                  ? 'generation_completed'
                  : 'generation_failed',
              durationMs: Date.now() - startedAt,
              result: updated?.imageUrl ? 'ok' : 'failed',
            })
          } catch (error) {
            console.error('[prefetch-images] generation failed', {
              recipeId,
              error,
            })
            revalidateRecipeDetail(recipeId)
            logImageGenerationEvent({
              route: request.nextUrl.pathname,
              method: request.method,
              recipeId,
              userId: auth.userId,
              imageStatus: 'FAILED',
              action: 'generation_failed',
              durationMs: Date.now() - startedAt,
              result: 'error',
            })
          }
        }
      })
    }

    return NextResponse.json({ scheduled, skipped })
  } catch (error) {
    console.error('prefetch-images error', error)
    return NextResponse.json(
      { error: 'Failed to prefetch recipe images' },
      { status: 500 }
    )
  }
}
