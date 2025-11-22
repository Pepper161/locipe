import { Ingredient, Prisma } from '@prisma/client'

import { prisma } from './prisma'
import type { RecipeWithIngredients } from './types'

export interface IngredientRecipeSearchResult {
  ingredients: Ingredient[]
  recipes: RecipeWithIngredients[]
}

/**
 * 受け取った候補文字列をトリム＆正規化してから重複を除去する。
 */
export function normalizeIngredientTerms(values: string[]): string[] {
  const normalized = new Set<string>()

  values.forEach((value) => {
    if (typeof value !== 'string') {
      return
    }

    const trimmed = value.trim()
    if (!trimmed) {
      return
    }

    const nfkc = trimmed.normalize('NFKC')
    const candidates = new Set([trimmed, nfkc])

    candidates.forEach((candidate) => {
      if (!candidate) {
        return
      }
      normalized.add(candidate)
      normalized.add(candidate.toLowerCase())
    })
  })

  return Array.from(normalized).filter(Boolean)
}

/**
 * Ingredient.name と aliases を候補名で検索し、紐づくレシピを最大4件返す。
 */
export async function findRecipesByIngredientTerms(
  rawTerms: string[],
  limit = 4
): Promise<IngredientRecipeSearchResult> {
  const terms = normalizeIngredientTerms(rawTerms)

  if (terms.length === 0) {
    return { ingredients: [], recipes: [] }
  }

  const nameConditions: Prisma.IngredientWhereInput[] = terms.map((term) => ({
    name: { equals: term, mode: 'insensitive' },
  }))

  const whereConditions: Prisma.IngredientWhereInput[] = []

  if (nameConditions.length > 0) {
    whereConditions.push(...nameConditions)
  }

  if (terms.length > 0) {
    whereConditions.push({ aliases: { hasSome: terms } })
  }

  if (whereConditions.length === 0) {
    return { ingredients: [], recipes: [] }
  }

  const where: Prisma.IngredientWhereInput =
    whereConditions.length === 1
      ? whereConditions[0]
      : { OR: whereConditions }

  const ingredientQueryInclude = {
    recipeIngredients: {
      include: {
        recipe: {
          include: {
            recipeIngredients: {
              include: {
                ingredient: {
                  select: {
                    id: true,
                    name: true,
                    aliases: true,
                    imageUrl: true,
                  },
                },
              },
            },
          },
        },
      },
    },
  } satisfies Prisma.IngredientInclude

  const ingredients = await prisma.ingredient.findMany({
    where,
    include: ingredientQueryInclude,
    orderBy: {
      updatedAt: 'desc',
    },
  })

  if (ingredients.length === 0) {
    return { ingredients: [], recipes: [] }
  }

  const recipeMap = new Map<number, RecipeWithIngredients>()

  type IngredientWithRecipes = Prisma.IngredientGetPayload<typeof ingredientQueryInclude>
  type RecipeJoinItem = IngredientWithRecipes['recipeIngredients'][number]

  ingredients.forEach((ingredient: IngredientWithRecipes) => {
    ingredient.recipeIngredients.forEach(({ recipe }: RecipeJoinItem) => {
      if (!recipeMap.has(recipe.id)) {
        recipeMap.set(recipe.id, recipe as RecipeWithIngredients)
      }
    })
  })

  return {
    ingredients,
    recipes: Array.from(recipeMap.values()).slice(0, limit),
  }
}
