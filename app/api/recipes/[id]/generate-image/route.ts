import { NextRequest, NextResponse } from 'next/server'

import { generateRecipeImage } from '@/lib/ai/generateRecipeImage'
import { areImagesDisabled } from '@/lib/image-delivery'
import { prisma } from '@/lib/prisma'
import { resolveRequestLocale } from '@/lib/request-locale'

type RouteParams = { id: string }

const IMAGE_STATUS_READY = 'READY' as const
const IMAGE_STATUS_FAILED = 'FAILED' as const

const ERROR_MESSAGES = {
  en: {
    invalidId: 'Invalid recipe ID',
    notFound: 'Recipe not found',
    statusFetchFailed: 'Failed to fetch recipe image status',
    generationFailed: 'Image generation failed',
  },
  ja: {
    invalidId: 'レシピIDが正しくありません',
    notFound: 'レシピが見つかりません',
    statusFetchFailed: '画像生成ステータスの取得に失敗しました',
    generationFailed: '画像の生成に失敗しました',
  },
} as const

type ErrorKey = keyof typeof ERROR_MESSAGES.en

function getErrorMessage(locale: string, key: ErrorKey) {
  const resolved = locale === 'ja' ? 'ja' : 'en'
  return ERROR_MESSAGES[resolved][key]
}

function resolveImageError(locale: string, status: string | null, error?: string | null) {
  if (status !== IMAGE_STATUS_FAILED) return error ?? null
  if (locale === 'ja') return getErrorMessage(locale, 'generationFailed')
  return error ?? getErrorMessage(locale, 'generationFailed')
}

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
  request: NextRequest,
  { params }: { params: RouteParams | Promise<RouteParams> }
) {
  try {
    if (areImagesDisabled()) {
      return NextResponse.json({
        status: 'NONE',
        imageUrl: null,
        error: null,
        disabled: true,
      })
    }

    const locale = await resolveRequestLocale(request)
    const resolved = await params
    const recipeId = Number(resolved.id)
    if (!Number.isFinite(recipeId)) {
      return NextResponse.json(
        { error: getErrorMessage(locale, 'invalidId') },
        { status: 400 }
      )
    }

    const recipe = await fetchStatus(recipeId)
    if (!recipe) {
      return NextResponse.json(
        { error: getErrorMessage(locale, 'notFound') },
        { status: 404 }
      )
    }

    return NextResponse.json({
      status: recipe.imageStatus,
      imageUrl: recipe.imageUrl,
      error: resolveImageError(locale, recipe.imageStatus, recipe.imageError),
    })
  } catch (error) {
    console.error('Recipe image status fetch failed', error)
    const locale = await resolveRequestLocale(request)
    return NextResponse.json(
      { error: getErrorMessage(locale, 'statusFetchFailed') },
      { status: 500 }
    )
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: RouteParams | Promise<RouteParams> }
) {
  try {
    const locale = await resolveRequestLocale(request)
    if (areImagesDisabled()) {
      return NextResponse.json(
        {
          status: 'FAILED',
          error: getErrorMessage(locale, 'generationFailed'),
          disabled: true,
        },
        { status: 503 }
      )
    }

    const resolved = await params
    const recipeId = Number(resolved.id)
    if (!Number.isFinite(recipeId)) {
      return NextResponse.json(
        { error: getErrorMessage(locale, 'invalidId') },
        { status: 400 }
      )
    }

    const recipe = await fetchStatus(recipeId)
    if (!recipe) {
      return NextResponse.json(
        { error: getErrorMessage(locale, 'notFound') },
        { status: 404 }
      )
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
      error: resolveImageError(
        locale,
        updated?.imageStatus ?? IMAGE_STATUS_FAILED,
        updated?.imageError ?? null
      ),
    })
  } catch (error) {
    console.error('Recipe image generation failed', error)
    const locale = await resolveRequestLocale(request)
    return NextResponse.json(
      {
        status: IMAGE_STATUS_FAILED,
        error: getErrorMessage(locale, 'generationFailed'),
      },
      { status: 500 }
    )
  }
}
