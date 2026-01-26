import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { randomUUID } from 'crypto'
import { generateDraftRecipe } from '@/lib/ai/generateDraftRecipe'
import { prisma } from '@/lib/prisma'
import {
  normalizeIngredientTerms,
  resolveIngredientIdsFromLabels,
} from '@/lib/ingredients'
import { resolveRequestLocale } from '@/lib/request-locale'
import type { RecipeWithIngredients } from '@/lib/types'
import {
  countRecipesByGenerationRequest,
  findOrCreateGenerationRequest,
} from '@/lib/generation-request'

export const runtime = 'nodejs'

const apiKey = process.env.GOOGLE_GEMINI_API_KEY
const geminiModel = process.env.GEMINI_MODEL ?? 'gemini-2.5-flash'
const PROMPT_VERSION = 'v1'

type ApiErrorCode = 'BAD_REQUEST' | 'AI_FAILED' | 'INTERNAL'

function buildErrorPayload(
  code: ApiErrorCode,
  message: string,
  details?: Record<string, unknown>
) {
  const requestId = randomUUID()
  console.error('[recipes-generate] error', {
    requestId,
    code,
    message,
    details,
  })
  return {
    ok: false,
    error: {
      code,
      message,
      details,
      requestId,
    },
  }
}

export async function POST(request: NextRequest) {
  try {
    if (!apiKey) {
      const errorPayload = buildErrorPayload(
        'AI_FAILED',
        'Gemini APIキーが設定されていません。'
      )
      return NextResponse.json(
        errorPayload,
        { status: 500 }
      )
    }

    const payload = (await request.json()) as {
      ingredientName?: string | null
      hints?: string | null
      excludeRecipeIds?: number[]
      allowOverLimit?: boolean
    }

    const ingredientName = payload?.ingredientName?.trim()
    if (!ingredientName) {
      const errorPayload = buildErrorPayload(
        'BAD_REQUEST',
        '食材名が不正です。'
      )
      return NextResponse.json(
        errorPayload,
        { status: 400 }
      )
    }

    const excludeRecipeIds = Array.isArray(payload?.excludeRecipeIds)
      ? payload.excludeRecipeIds.filter((id) => Number.isFinite(id))
      : []

    const locale = await resolveRequestLocale(request)
    const existingRecipes = await fetchExistingRecipes(
      ingredientName,
      excludeRecipeIds
    )
    const ingredientIds = await fetchIngredientIds(ingredientName)
    let generationBaseCount = existingRecipes.length
    if (ingredientIds.length > 0) {
      const requestStart = Date.now()
      const request = await findOrCreateGenerationRequest({
        ingredientIds,
        locale,
        region: null,
        promptVersion: PROMPT_VERSION,
        params: {
          ingredientName,
          hints: payload?.hints ?? null,
          promptVersion: PROMPT_VERSION,
        },
      })
      const requestCount = await countRecipesByGenerationRequest(request.id)
      const legacyCount = await prisma.recipe.count({
        where: {
          generationIngredientId: { in: ingredientIds },
          generationRequestId: null,
        },
      })
      generationBaseCount = requestCount > 0 ? requestCount : legacyCount
      console.info('[recipes-generate] generation request lookup', {
        requestId: request.id,
        requestCount,
        legacyCount,
        baseCount: generationBaseCount,
        ms: Date.now() - requestStart,
      })
    }

    if (generationBaseCount >= 4 && !payload?.allowOverLimit) {
      return NextResponse.json({ ok: true, recipeId: null, generated: false })
    }

    let draft =
      (await generateDraftRecipe({
        ingredientName,
        hints: payload?.hints ?? null,
        locationHint: 'No location data provided.',
        locale,
        promptVersion: PROMPT_VERSION,
        ingredientIds,
        apiKey,
        model: geminiModel,
        skipCache: true,
        dedupeRecipes: existingRecipes,
      })) ?? null

    if (!draft) {
      draft = await generateDraftRecipe({
        ingredientName,
        hints: payload?.hints ?? null,
        locationHint: 'No location data provided.',
        locale,
        promptVersion: PROMPT_VERSION,
        ingredientIds,
        apiKey,
        model: geminiModel,
        skipCache: true,
        allowLanguageFallback: true,
        dedupeRecipes: existingRecipes,
      })
    }

    if (!draft) {
      const errorPayload = buildErrorPayload(
        'AI_FAILED',
        'レシピ生成に失敗しました。'
      )
      return NextResponse.json(
        errorPayload,
        { status: 502 }
      )
    }

    return NextResponse.json({ ok: true, recipeId: draft.id, generated: true })
  } catch (error) {
    console.error('Generate recipe failed', error)
    const errorPayload = buildErrorPayload(
      'INTERNAL',
      'レシピ生成に失敗しました。'
    )
    return NextResponse.json(
      errorPayload,
      { status: 500 }
    )
  }
}

async function fetchIngredientIds(ingredientName: string): Promise<number[]> {
  const terms = normalizeIngredientTerms([ingredientName])
  if (terms.length === 0) return []

  return resolveIngredientIdsFromLabels(terms)
}

async function fetchExistingRecipes(
  ingredientName: string,
  excludeRecipeIds: number[]
): Promise<RecipeWithIngredients[]> {
  const terms = normalizeIngredientTerms([ingredientName])
  if (terms.length === 0) return []

  const whereIngredients = await prisma.ingredient.findMany({
    where: {
      OR: [
        ...terms.map((term) => ({ name: { equals: term, mode: Prisma.QueryMode.insensitive } })),
        ...terms.map((term) => ({ nameJa: { equals: term, mode: Prisma.QueryMode.insensitive } })),
        { aliases: { hasSome: terms } },
      ],
    },
    select: { id: true },
  })

  const ingredientIds = whereIngredients.map((item) => item.id)
  if (ingredientIds.length === 0) return []

  return prisma.recipe.findMany({
    where: {
      ...(excludeRecipeIds.length ? { id: { notIn: excludeRecipeIds } } : {}),
      OR: [
        {
          recipeIngredients: {
            some: { ingredientId: { in: ingredientIds } },
          },
        },
        { generationIngredientId: { in: ingredientIds } },
      ],
    },
    include: {
      recipeIngredients: {
        include: {
          ingredient: {
            select: {
              id: true,
              name: true,
              nameJa: true,
              aliases: true,
              imageUrl: true,
                imageStatus: true,
                imageError: true,
                imageGeneratedAt: true,
            },
          },
        },
      },
    },
    orderBy: [{ updatedAt: 'desc' }],
    take: 20,
  })
}
