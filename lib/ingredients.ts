import { Ingredient, Prisma } from '@prisma/client'

import { prisma } from './prisma'
import { localizeIngredientName, localizeRecipes } from './recipes'
import type {
  LocalizedRecipe,
  RecipeWithIngredients,
  SupportedLocale,
} from './types'

export interface IngredientRecipeSearchResult {
  ingredients: Ingredient[]
  recipes: LocalizedRecipe[]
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
  limit = 4,
  locale: SupportedLocale = 'en'
): Promise<IngredientRecipeSearchResult> {
  const terms = normalizeIngredientTerms(rawTerms)

  if (terms.length === 0) {
    return { ingredients: [], recipes: [] }
  }

  const nameConditions: Prisma.IngredientWhereInput[] = terms.flatMap((term) => [
    { name: { equals: term, mode: 'insensitive' } },
    { nameEn: { equals: term, mode: 'insensitive' } },
    { nameJa: { equals: term, mode: 'insensitive' } },
  ])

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

  const ingredients = await prisma.ingredient.findMany({
    where,
    include: {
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
                      nameEn: true,
                      nameJa: true,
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
    },
    orderBy: {
      updatedAt: 'desc',
    },
  })

  if (ingredients.length === 0) {
    return { ingredients: [], recipes: [] }
  }

  const recipeMap = new Map<number, RecipeWithIngredients>()

  ingredients.forEach((ingredient) => {
    ingredient.recipeIngredients.forEach(({ recipe }) => {
      if (!recipeMap.has(recipe.id)) {
        recipeMap.set(recipe.id, recipe as RecipeWithIngredients)
      }
    })
  })

  const sortedRecipes = Array.from(recipeMap.values()).sort((a, b) => {
    const aTime = new Date(a.updatedAt).getTime()
    const bTime = new Date(b.updatedAt).getTime()
    return bTime - aTime
  })

  const localizedIngredients = ingredients.map((ingredient) => ({
    ...ingredient,
    name: localizeIngredientName(ingredient, locale),
  }))

  return {
    ingredients: localizedIngredients,
    recipes: localizeRecipes(sortedRecipes.slice(0, limit), locale),
  }
}
