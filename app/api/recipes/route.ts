import { NextRequest, NextResponse } from 'next/server'

import { findRecipesByIngredientId } from '@/lib/ingredients'
import { prisma } from '@/lib/prisma'
import { resolveRequestLocale } from '@/lib/request-locale'

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const ingredientIdRaw = searchParams.get('ingredientId')?.trim()
    const generationRequestIdRaw = searchParams
      .get('generationRequestId')
      ?.trim()

    if (!ingredientIdRaw) {
      return NextResponse.json(
        { error: 'ingredientId is required' },
        { status: 400 }
      )
    }

    const ingredientId = Number(ingredientIdRaw)
    if (!Number.isFinite(ingredientId)) {
      return NextResponse.json(
        { error: 'ingredientId must be a number' },
        { status: 400 }
      )
    }

    const locale = await resolveRequestLocale(request)
    const generationRequestId = generationRequestIdRaw
      ? Number(generationRequestIdRaw)
      : null
    const hasGenerationRequestId =
      Number.isFinite(generationRequestId) && generationRequestId !== null
    const recipes = hasGenerationRequestId
      ? await findRecipesByGenerationRequest(
          ingredientId,
          generationRequestId as number,
          locale
        )
      : (await findRecipesByIngredientId(ingredientId, 4, locale)).recipes
    const currentCount = await countRecipesForIngredient(
      ingredientId,
      Number.isFinite(generationRequestId) ? generationRequestId : null
    )
    const targetCount = 4
    const isGenerating =
      Number.isFinite(generationRequestId) && currentCount < targetCount

    return NextResponse.json({
      recipes,
      currentCount,
      targetCount,
      isGenerating,
    })
  } catch (error) {
    console.error('Recipe fetch error:', error)
    return NextResponse.json(
      { error: 'レシピの取得に失敗しました' },
      { status: 500 }
    )
  }
}

async function countRecipesForIngredient(
  ingredientId: number,
  generationRequestId: number | null
) {
  return prisma.recipe.count({
    where: {
      OR: [
        { recipeIngredients: { some: { ingredientId } } },
        { generationIngredientId: ingredientId },
        ...(generationRequestId ? [{ generationRequestId }] : []),
      ],
    },
  })
}

async function findRecipesByGenerationRequest(
  ingredientId: number,
  generationRequestId: number,
  locale: string
) {
  const recipes = await prisma.recipe.findMany({
    where: {
      OR: [
        { generationRequestId },
        { recipeIngredients: { some: { ingredientId } } },
        { generationIngredientId: ingredientId },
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
    orderBy: { updatedAt: 'desc' },
    take: 4,
  })
  const { localizeRecipes } = await import('@/lib/recipes')
  return localizeRecipes(recipes, locale === 'ja' ? 'ja' : 'en')
}
