import { NextRequest, NextResponse } from 'next/server'
import { randomUUID } from 'crypto'

import { generateIngredientImage } from '@/lib/ai/generateIngredientImage'
import {
  authenticateImageGenerationRequest,
  logImageGenerationEvent,
} from '@/lib/image-generation-guard'
import { areImagesDisabled } from '@/lib/image-delivery'
import { prisma } from '@/lib/prisma'
import { resolveRequestLocale } from '@/lib/request-locale'

const IMAGE_STATUS_READY = 'READY' as const
const IMAGE_STATUS_PENDING = 'PENDING' as const

function buildErrorPayload(
  code: string,
  message: string,
  details?: Record<string, unknown>
) {
  const requestId = randomUUID()
  console.error('[ingredient-image] error', { requestId, code, message, details })
  return { ok: false, error: { code, message, details, requestId } }
}

async function fetchStatus(ingredientId: number) {
  return prisma.ingredient.findUnique({
    where: { id: ingredientId },
    select: {
      id: true,
      imageUrl: true,
      imageStatus: true,
      imageError: true,
      imageGeneratedAt: true,
    },
  })
}

type RouteParams = { id: string }

async function resolveParams(
  params: RouteParams | Promise<RouteParams>
): Promise<RouteParams> {
  if (
    params &&
    typeof params === 'object' &&
    'then' in params &&
    typeof (params as Promise<RouteParams>).then === 'function'
  ) {
    return await (params as Promise<RouteParams>)
  }
  return params as RouteParams
}

export async function GET(
  request: NextRequest,
  { params }: { params: RouteParams | Promise<RouteParams> }
) {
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
      buildErrorPayload('UNAUTHORIZED', 'Authentication is required'),
      { status: auth.status }
    )
  }

  if (areImagesDisabled()) {
    return NextResponse.json({
      ok: true,
      id: null,
      imageUrl: null,
      imageStatus: 'NONE',
      imageError: null,
      imageGeneratedAt: null,
      disabled: true,
    })
  }

  const resolved = await resolveParams(params)
  const id = Number(resolved.id)
  if (!Number.isFinite(id)) {
    return NextResponse.json(
      buildErrorPayload('BAD_REQUEST', 'Invalid ingredient ID'),
      { status: 400 }
    )
  }

  const ingredient = await fetchStatus(id)
  if (!ingredient) {
    return NextResponse.json(
      buildErrorPayload('NOT_FOUND', 'Ingredient not found'),
      { status: 404 }
    )
  }

  return NextResponse.json({ ok: true, ...ingredient })
}

export async function POST(
  request: NextRequest,
  { params }: { params: RouteParams | Promise<RouteParams> }
) {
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
      buildErrorPayload('UNAUTHORIZED', 'Authentication is required'),
      { status: auth.status }
    )
  }

  if (areImagesDisabled()) {
    const locale = await resolveRequestLocale(request)
    return NextResponse.json(
      buildErrorPayload(
        'IMAGES_DISABLED',
        locale === 'ja' ? '画像機能は一時停止中です' : 'Images are temporarily disabled'
      ),
      { status: 503 }
    )
  }

  const resolved = await resolveParams(params)
  const id = Number(resolved.id)
  if (!Number.isFinite(id)) {
    return NextResponse.json(
      buildErrorPayload('BAD_REQUEST', 'Invalid ingredient ID'),
      { status: 400 }
    )
  }

  const ingredient = await fetchStatus(id)
  if (!ingredient) {
    return NextResponse.json(
      buildErrorPayload('NOT_FOUND', 'Ingredient not found'),
      { status: 404 }
    )
  }

  if (ingredient.imageUrl || ingredient.imageStatus === IMAGE_STATUS_READY) {
    return NextResponse.json({ ok: true, ...ingredient })
  }

  if (ingredient.imageStatus === IMAGE_STATUS_PENDING) {
    return NextResponse.json({ ok: true, ...ingredient })
  }

  const updated = await generateIngredientImage({ ingredientId: id })
  if (!updated) {
    const locale = await resolveRequestLocale(request)
    return NextResponse.json(
      buildErrorPayload(
        'GENERATION_FAILED',
        locale === 'ja' ? '画像の生成に失敗しました' : 'Image generation failed'
      ),
      { status: 500 }
    )
  }

  return NextResponse.json({ ok: true, ...updated })
}
