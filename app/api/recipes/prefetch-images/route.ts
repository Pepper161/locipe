import { NextRequest, NextResponse, after } from 'next/server'

import { generateRecipeImage } from '@/lib/ai/generateRecipeImage'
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

export async function POST(request: NextRequest) {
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
        },
      })

      if (updated.count === 1) {
        scheduled.push(recipeId)
      } else {
        skipped.push(recipeId)
      }
    }

    if (scheduled.length > 0) {
      after(async () => {
        for (const recipeId of scheduled) {
          try {
            await generateRecipeImage({ recipeId, forcePending: true })
          } catch (error) {
            console.error('[prefetch-images] generation failed', {
              recipeId,
              error,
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
