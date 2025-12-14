import { NextRequest, NextResponse } from 'next/server'

import { generateRecipeImage } from '@/lib/ai/generateRecipeImage'
import { prisma } from '@/lib/prisma'

type RouteParams = { id: string }

const IMAGE_STATUS_READY = 'READY' as const
const IMAGE_STATUS_FAILED = 'FAILED' as const

async function fetchStatus(recipeId: number) {
  return prisma.recipe.findUnique({
    where: { id: recipeId },
    select: {
      id: true,
      imageUrl: true,
      imageStatus: true,
      imageError: true,
    },
  })
}

export async function GET(
  _request: NextRequest,
  { params }: { params: RouteParams | Promise<RouteParams> }
) {
  try {
    const resolved = await params
    const recipeId = Number(resolved.id)
    if (!Number.isFinite(recipeId)) {
      return NextResponse.json({ error: 'Invalid recipe ID' }, { status: 400 })
    }

    const recipe = await fetchStatus(recipeId)
    if (!recipe) {
      return NextResponse.json({ error: 'Recipe not found' }, { status: 404 })
    }

    return NextResponse.json({
      status: recipe.imageStatus,
      imageUrl: recipe.imageUrl,
      error: recipe.imageError,
    })
  } catch (error) {
    console.error('Recipe image status fetch failed', error)
    return NextResponse.json(
      { error: 'Failed to fetch recipe image status' },
      { status: 500 }
    )
  }
}

export async function POST(
  _request: NextRequest,
  { params }: { params: RouteParams | Promise<RouteParams> }
) {
  try {
    const resolved = await params
    const recipeId = Number(resolved.id)
    if (!Number.isFinite(recipeId)) {
      return NextResponse.json({ error: 'Invalid recipe ID' }, { status: 400 })
    }

    const recipe = await fetchStatus(recipeId)
    if (!recipe) {
      return NextResponse.json({ error: 'Recipe not found' }, { status: 404 })
    }

    if (recipe.imageUrl || recipe.imageStatus === IMAGE_STATUS_READY) {
      return NextResponse.json({
        status: IMAGE_STATUS_READY,
        imageUrl: recipe.imageUrl,
        error: null,
      })
    }

    await generateRecipeImage({ recipeId })

    const updated = await fetchStatus(recipeId)

    return NextResponse.json({
      status: updated?.imageStatus ?? IMAGE_STATUS_FAILED,
      imageUrl: updated?.imageUrl ?? null,
      error: updated?.imageError ?? null,
    })
  } catch (error) {
    console.error('Recipe image generation failed', error)
    return NextResponse.json(
      { status: IMAGE_STATUS_FAILED, error: 'Image generation failed' },
      { status: 500 }
    )
  }
}
