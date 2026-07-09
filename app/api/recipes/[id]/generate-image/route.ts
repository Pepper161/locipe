import { NextRequest, NextResponse, after } from 'next/server'
import { revalidatePath, revalidateTag } from 'next/cache'

import { generateRecipeImage } from '@/lib/ai/generateRecipeImage'
import {
  authenticateImageGenerationRequest,
  getRecipeImageRateLimitWindowMs,
  isRecipeImageRateLimited,
  logImageGenerationEvent,
} from '@/lib/image-generation-guard'
import { areImagesDisabled } from '@/lib/image-delivery'
import { prisma } from '@/lib/prisma'
import { resolveRequestLocale } from '@/lib/request-locale'

type RouteParams = { id: string }

const IMAGE_STATUS_NONE = 'NONE' as const
const IMAGE_STATUS_READY = 'READY' as const
const IMAGE_STATUS_PENDING = 'PENDING' as const
const IMAGE_STATUS_FAILED = 'FAILED' as const

const ERROR_MESSAGES = {
  en: {
    invalidId: 'Invalid recipe ID',
    notFound: 'Recipe not found',
    statusFetchFailed: 'Failed to fetch recipe image status',
    generationFailed: 'Image generation failed',
    unauthorized: 'Sign in is required to generate recipe images.',
    alreadyGenerating: 'Recipe image generation is already in progress.',
    rateLimited: 'Please wait before requesting image generation again.',
  },
  ja: {
    invalidId: 'レシピIDが正しくありません',
    notFound: 'レシピが見つかりません',
    statusFetchFailed: '画像生成ステータスの取得に失敗しました',
    generationFailed: '画像の生成に失敗しました',
    unauthorized: 'レシピ画像を生成するにはログインが必要です。',
    alreadyGenerating: 'このレシピの画像はすでに生成中です。',
    rateLimited: '画像生成の再実行は少し待ってからお試しください。',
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

async function resolveParams(
  params: RouteParams | Promise<RouteParams>
): Promise<RouteParams> {
  if (
    params &&
    typeof params === 'object' &&
    'then' in params &&
    typeof (params as Promise<RouteParams>).then === 'function'
  ) {
    return await params
  }

  return params
}

async function fetchStatus(recipeId: number) {
  return prisma.recipe.findUnique({
    where: { id: recipeId },
    select: {
      id: true,
      imageUrl: true,
      imageStatus: true,
      imageError: true,
      imageRequestedAt: true,
    },
  })
}

function imageStatusPayload(locale: string, recipe: Awaited<ReturnType<typeof fetchStatus>>) {
  return {
    status: recipe?.imageStatus ?? IMAGE_STATUS_FAILED,
    imageUrl: recipe?.imageUrl ?? null,
    error: resolveImageError(
      locale,
      recipe?.imageStatus ?? IMAGE_STATUS_FAILED,
      recipe?.imageError ?? null
    ),
  }
}

function revalidateRecipeDetail(recipeId: number) {
  revalidateTag('recipe-detail', 'max')
  revalidatePath(`/en/recipes/${recipeId}`)
  revalidatePath(`/ja/recipes/${recipeId}`)
}

export async function GET(
  request: NextRequest,
  { params }: { params: RouteParams | Promise<RouteParams> }
) {
  const startedAt = Date.now()
  let recipeId: number | null = null
  let userId: string | null = null

  try {
    const auth = authenticateImageGenerationRequest(request)
    if (!auth.ok) {
      logImageGenerationEvent({
        route: request.nextUrl.pathname,
        method: request.method,
        recipeId,
        userId,
        imageStatus: null,
        action: 'unauthorized',
        durationMs: Date.now() - startedAt,
        result: auth.result,
      })
      return NextResponse.json(
        { error: getErrorMessage('en', 'unauthorized') },
        { status: auth.status }
      )
    }
    userId = auth.userId

    if (areImagesDisabled()) {
      return NextResponse.json({
        status: IMAGE_STATUS_NONE,
        imageUrl: null,
        error: null,
        disabled: true,
      })
    }

    const locale = await resolveRequestLocale(request)
    const resolved = await resolveParams(params)
    recipeId = Number(resolved.id)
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

    logImageGenerationEvent({
      route: request.nextUrl.pathname,
      method: request.method,
      recipeId,
      userId,
      imageStatus: recipe.imageStatus,
      action: 'poll_status',
      durationMs: Date.now() - startedAt,
      result: 'ok',
    })

    return NextResponse.json(imageStatusPayload(locale, recipe))
  } catch (error) {
    console.error('Recipe image status fetch failed', error)
    const locale = await resolveRequestLocale(request)
    logImageGenerationEvent({
      route: request.nextUrl.pathname,
      method: request.method,
      recipeId,
      userId,
      imageStatus: null,
      action: 'poll_status',
      durationMs: Date.now() - startedAt,
      result: 'error',
    })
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
  const startedAt = Date.now()
  const locale = await resolveRequestLocale(request)
  let recipeId: number | null = null
  let userId: string | null = null

  try {
    const auth = authenticateImageGenerationRequest(request)
    if (!auth.ok) {
      logImageGenerationEvent({
        route: request.nextUrl.pathname,
        method: request.method,
        recipeId,
        userId,
        imageStatus: null,
        action: 'unauthorized',
        durationMs: Date.now() - startedAt,
        result: auth.result,
      })
      return NextResponse.json(
        { error: getErrorMessage(locale, 'unauthorized') },
        { status: auth.status }
      )
    }
    userId = auth.userId

    if (areImagesDisabled()) {
      return NextResponse.json(
        {
          status: IMAGE_STATUS_FAILED,
          error: getErrorMessage(locale, 'generationFailed'),
          disabled: true,
        },
        { status: 503 }
      )
    }

    const resolved = await resolveParams(params)
    recipeId = Number(resolved.id)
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
      logImageGenerationEvent({
        route: request.nextUrl.pathname,
        method: request.method,
        recipeId,
        userId,
        imageStatus: recipe.imageStatus,
        action: 'generation_skipped_existing',
        durationMs: Date.now() - startedAt,
        result: 'existing_image',
      })
      return NextResponse.json(imageStatusPayload(locale, recipe), { status: 200 })
    }

    if (recipe.imageStatus === IMAGE_STATUS_PENDING) {
      logImageGenerationEvent({
        route: request.nextUrl.pathname,
        method: request.method,
        recipeId,
        userId,
        imageStatus: recipe.imageStatus,
        action: 'generation_skipped_in_progress',
        durationMs: Date.now() - startedAt,
        result: 'already_pending',
      })
      return NextResponse.json(
        {
          ...imageStatusPayload(locale, recipe),
          error: getErrorMessage(locale, 'alreadyGenerating'),
        },
        { status: 409 }
      )
    }

    if (isRecipeImageRateLimited(recipe.imageRequestedAt)) {
      logImageGenerationEvent({
        route: request.nextUrl.pathname,
        method: request.method,
        recipeId,
        userId,
        imageStatus: recipe.imageStatus,
        action: 'rate_limited',
        durationMs: Date.now() - startedAt,
        result: 'recipe_window',
      })
      return NextResponse.json(
        {
          ...imageStatusPayload(locale, recipe),
          error: getErrorMessage(locale, 'rateLimited'),
        },
        { status: 429 }
      )
    }

    const rateLimitThreshold = new Date(Date.now() - getRecipeImageRateLimitWindowMs())
    const claimed = await prisma.recipe.updateMany({
      where: {
        id: recipeId,
        imageUrl: null,
        imageStatus: { in: [IMAGE_STATUS_NONE, IMAGE_STATUS_FAILED] },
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
      const current = await fetchStatus(recipeId)
      const status = current?.imageStatus ?? IMAGE_STATUS_FAILED
      const isInProgress = status === IMAGE_STATUS_PENDING
      const action = isInProgress ? 'generation_skipped_in_progress' : 'rate_limited'
      logImageGenerationEvent({
        route: request.nextUrl.pathname,
        method: request.method,
        recipeId,
        userId,
        imageStatus: status,
        action,
        durationMs: Date.now() - startedAt,
        result: 'claim_failed',
      })
      return NextResponse.json(
        {
          ...imageStatusPayload(locale, current),
          error: getErrorMessage(locale, isInProgress ? 'alreadyGenerating' : 'rateLimited'),
        },
        { status: isInProgress ? 409 : 429 }
      )
    }

    revalidateRecipeDetail(recipeId)

    logImageGenerationEvent({
      route: request.nextUrl.pathname,
      method: request.method,
      recipeId,
      userId,
      imageStatus: IMAGE_STATUS_PENDING,
      action: 'generation_started',
      durationMs: Date.now() - startedAt,
      result: 'accepted',
    })

    after(async () => {
      const generationStartedAt = Date.now()
      try {
        const updated = await generateRecipeImage({ recipeId: recipeId!, forcePending: true })
        revalidateRecipeDetail(recipeId!)
        logImageGenerationEvent({
          route: request.nextUrl.pathname,
          method: request.method,
          recipeId,
          userId,
          imageStatus: updated?.imageStatus ?? IMAGE_STATUS_FAILED,
          action:
            updated?.imageStatus === IMAGE_STATUS_READY
              ? 'generation_completed'
              : 'generation_failed',
          durationMs: Date.now() - generationStartedAt,
          result: updated?.imageUrl ? 'ok' : 'failed',
        })
      } catch (error) {
        console.error('Recipe image generation failed', error)
        revalidateRecipeDetail(recipeId!)
        logImageGenerationEvent({
          route: request.nextUrl.pathname,
          method: request.method,
          recipeId,
          userId,
          imageStatus: IMAGE_STATUS_FAILED,
          action: 'generation_failed',
          durationMs: Date.now() - generationStartedAt,
          result: 'error',
        })
      }
    })

    return NextResponse.json(
      {
        status: IMAGE_STATUS_PENDING,
        imageUrl: null,
        error: null,
      },
      { status: 202 }
    )
  } catch (error) {
    console.error('Recipe image generation failed', error)
    logImageGenerationEvent({
      route: request.nextUrl.pathname,
      method: request.method,
      recipeId,
      userId,
      imageStatus: IMAGE_STATUS_FAILED,
      action: 'generation_failed',
      durationMs: Date.now() - startedAt,
      result: 'error',
    })
    return NextResponse.json(
      {
        status: IMAGE_STATUS_FAILED,
        error: getErrorMessage(locale, 'generationFailed'),
      },
      { status: 500 }
    )
  }
}
