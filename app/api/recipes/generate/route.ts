import { NextRequest, NextResponse, after } from 'next/server'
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

export const runtime = 'nodejs'

const apiKey = process.env.GOOGLE_GEMINI_API_KEY
const geminiModel = process.env.GEMINI_MODEL ?? 'gemini-2.5-flash'
const PROMPT_VERSION = 'v1'
const MIN_INTERVAL_MS = 60 * 1000
const DAILY_LIMIT = 5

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
      return NextResponse.json(errorPayload, { status: 500 })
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
      return NextResponse.json(errorPayload, { status: 400 })
    }

    const now = Date.now()
    const lastAtRaw = request.cookies.get('__gen_last')?.value
    const lastAt = lastAtRaw ? Number(lastAtRaw) : null
    if (Number.isFinite(lastAt) && now - Number(lastAt) < MIN_INTERVAL_MS) {
      const errorPayload = buildErrorPayload(
        'BAD_REQUEST',
        '連続での生成はできません。少し待ってから再試行してください。'
      )
      return NextResponse.json(errorPayload, { status: 429 })
    }

    const today = new Date().toISOString().slice(0, 10)
    const dailyRaw = request.cookies.get('__gen_daily')?.value ?? ''
    const [storedDate, storedCountRaw] = dailyRaw.split(':')
    const storedCount = Number(storedCountRaw)
    const dailyCount =
      storedDate === today && Number.isFinite(storedCount) ? storedCount : 0
    if (dailyCount >= DAILY_LIMIT) {
      const errorPayload = buildErrorPayload(
        'BAD_REQUEST',
        '本日の生成上限に達しました。'
      )
      return NextResponse.json(errorPayload, { status: 429 })
    }

    const excludeRecipeIds = Array.isArray(payload?.excludeRecipeIds)
      ? payload.excludeRecipeIds.filter((id) => Number.isFinite(id))
      : []

    after(async () => {
      try {
        const locale = await resolveRequestLocale(request)
        const existingRecipes = await fetchExistingRecipes(
          ingredientName,
          excludeRecipeIds
        )
        const ingredientIds = await fetchIngredientIds(ingredientName)
        if (existingRecipes.length >= 4 && !payload?.allowOverLimit) {
          return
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
      } catch (error) {
        console.error('[recipes-generate] background failed', error)
      }
    })

    const response = NextResponse.json(
      { ok: true, queued: true },
      { status: 202 }
    )
    response.cookies.set('__gen_last', String(now), {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
    })
    response.cookies.set('__gen_daily', `${today}:${dailyCount + 1}`, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
    })
    return response
  } catch (error) {
    console.error('Generate recipe failed', error)
    const errorPayload = buildErrorPayload(
      'INTERNAL',
      'レシピ生成に失敗しました。'
    )
    return NextResponse.json(errorPayload, { status: 500 })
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
        { generationRequestId: { not: null } },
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
    orderBy: [{ createdAt: 'desc' }],
    take: 20,
  })
}
