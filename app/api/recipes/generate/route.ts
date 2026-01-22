import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { generateDraftRecipe } from '@/lib/ai/generateDraftRecipe'
import { prisma } from '@/lib/prisma'
import { normalizeIngredientTerms } from '@/lib/ingredients'
import { resolveRequestLocale } from '@/lib/request-locale'
import type { RecipeWithIngredients } from '@/lib/types'

export const runtime = 'nodejs'

const apiKey = process.env.GOOGLE_GEMINI_API_KEY
const geminiModel = process.env.GEMINI_MODEL ?? 'gemini-2.5-flash'
const PROMPT_VERSION = 'v1'

export async function POST(request: NextRequest) {
  try {
    if (!apiKey) {
      return NextResponse.json(
        { error: 'Gemini API?????????????' },
        { status: 500 }
      )
    }

    const payload = (await request.json()) as {
      ingredientName?: string | null
      hints?: string | null
      excludeRecipeIds?: number[]
    }

    const ingredientName = payload?.ingredientName?.trim()
    if (!ingredientName) {
      return NextResponse.json(
        { error: '?????????????' },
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
      return NextResponse.json(
        { error: '?????????????' },
        { status: 502 }
      )
    }

    return NextResponse.json({ ok: true, recipeId: draft.id })
  } catch (error) {
    console.error('Generate recipe failed', error)
    return NextResponse.json(
      { error: '?????????????' },
      { status: 500 }
    )
  }
}

async function fetchIngredientIds(ingredientName: string): Promise<number[]> {
  const terms = normalizeIngredientTerms([ingredientName])
  if (terms.length === 0) return []

  const ingredients = await prisma.ingredient.findMany({
    where: {
      OR: [
        ...terms.map((term) => ({ name: { equals: term, mode: Prisma.QueryMode.insensitive } })),
        ...terms.map((term) => ({ nameJa: { equals: term, mode: Prisma.QueryMode.insensitive } })),
        { aliases: { hasSome: terms } },
      ],
    },
    select: { id: true },
  })

  return ingredients.map((item) => item.id)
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
            },
          },
        },
      },
    },
    orderBy: [{ updatedAt: 'desc' }],
    take: 20,
  })
}
