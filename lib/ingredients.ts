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
  totalCount: number
}

export interface IngredientRecipeLookupResult {
  recipes: LocalizedRecipe[]
}

type IngredientCache = {
  expiresAt: number
  items: Ingredient[]
  labelMap: Map<string, Ingredient>
}

const INGREDIENT_CACHE_TTL_MS = 5 * 60 * 1000
let ingredientCache: IngredientCache | null = null

export function normalizeIngredientLabel(label: string): string {
  if (!label) return ''
  const trimmed = label.trim().toLowerCase()
  if (!trimmed) return ''
  const stripped = trimmed.replace(/["'`’“”()（）［］\[\]{}<>]/g, ' ')
  return stripped.replace(/\s+/g, ' ').trim()
}

function buildLabelVariants(label: string): string[] {
  const normalized = normalizeIngredientLabel(label)
  if (!normalized) return []
  const noSpace = normalized.replace(/\s+/g, '')
  const variants = new Set([normalized, noSpace])
  return Array.from(variants)
}

async function loadIngredientCache(): Promise<IngredientCache> {
  const items = await prisma.ingredient.findMany()
  const labelMap = new Map<string, Ingredient>()

  items.forEach((ingredient) => {
    const labels = [
      ingredient.name,
      ingredient.nameJa ?? '',
      ...(ingredient.aliases ?? []),
    ].filter(Boolean)

    labels.forEach((label) => {
      buildLabelVariants(label).forEach((variant) => {
        if (!variant || labelMap.has(variant)) return
        labelMap.set(variant, ingredient)
      })
    })
  })

  return {
    expiresAt: Date.now() + INGREDIENT_CACHE_TTL_MS,
    items,
    labelMap,
  }
}

async function getIngredientCache(): Promise<IngredientCache> {
  if (ingredientCache && ingredientCache.expiresAt > Date.now()) {
    return ingredientCache
  }
  ingredientCache = await loadIngredientCache()
  return ingredientCache
}

export function invalidateIngredientCache() {
  ingredientCache = null
}

export async function resolveIngredientByLabel(
  label: string
): Promise<Ingredient | null> {
  const normalized = normalizeIngredientLabel(label)
  if (!normalized) return null
  const cache = await getIngredientCache()
  return cache.labelMap.get(normalized) ?? null
}

export async function resolveIngredientByLabels(
  labels: string[]
): Promise<Ingredient | null> {
  for (const label of labels) {
    const resolved = await resolveIngredientByLabel(label)
    if (resolved) return resolved
  }
  return null
}

export async function resolveIngredientIdsFromLabels(
  labels: string[]
): Promise<number[]> {
  const cache = await getIngredientCache()
  const ids = new Set<number>()
  labels.forEach((label) => {
    buildLabelVariants(label).forEach((variant) => {
      const hit = cache.labelMap.get(variant)
      if (hit) ids.add(hit.id)
    })
  })
  return Array.from(ids)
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
    const normalizedLabel = normalizeIngredientLabel(trimmed)
    if (normalizedLabel) {
      candidates.add(normalizedLabel)
      candidates.add(normalizedLabel.replace(/\s+/g, ''))
    }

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
    return { ingredients: [], recipes: [], totalCount: 0 }
  }

  const resolvedIds = await resolveIngredientIdsFromLabels(terms)
  const where: Prisma.IngredientWhereInput =
    resolvedIds.length > 0
      ? { id: { in: resolvedIds } }
      : {
          OR: [
            ...terms.map((term) => ({
              name: { equals: term, mode: 'insensitive' as Prisma.QueryMode },
            })),
            ...terms.map((term) => ({
              nameJa: { equals: term, mode: 'insensitive' as Prisma.QueryMode },
            })),
            { aliases: { hasSome: terms } },
          ],
        }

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
          },
        },
      },
    },
    orderBy: {
      updatedAt: 'desc',
    },
  })

  if (ingredients.length === 0) {
    return { ingredients: [], recipes: [], totalCount: 0 }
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
    totalCount: sortedRecipes.length,
  }
}

export async function findRecipesByIngredientId(
  ingredientId: number,
  limit = 4,
  locale: SupportedLocale = 'en'
): Promise<IngredientRecipeLookupResult> {
  if (!Number.isFinite(ingredientId)) {
    return { recipes: [] }
  }

  const recipes = await prisma.recipe.findMany({
    where: {
      OR: [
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
    orderBy: {
      updatedAt: 'desc',
    },
    take: limit,
  })

  return { recipes: localizeRecipes(recipes, locale) }
}
