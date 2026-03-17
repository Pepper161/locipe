import type { Prisma } from '@prisma/client'

import { RecipesPageClient } from '@/components/recipes-page-client'
import { prisma } from '@/lib/prisma'
import { localizeIngredientName, localizeRecipes, normalizeLocale } from '@/lib/recipes'

type RecipesPageProps = {
  params: { locale: string } | Promise<{ locale: string }>
  searchParams?:
    | { ingredient?: string; limit?: string }
    | Promise<{ ingredient?: string; limit?: string }>
}

const DEFAULT_EXPLORE_LIMIT = 12
const MAX_EXPLORE_LIMIT = 48

const ingredientSelect = {
  id: true,
  name: true,
  nameJa: true,
  aliases: true,
  imageUrl: true,
  imageStatus: true,
  imageError: true,
  imageGeneratedAt: true,
} as const

type IngredientUsageCountRow = {
  ingredientId: number
  _count: {
    ingredientId: number
  }
}

type GeneratedIngredientCountRow = {
  generationIngredientId: number | null
  _count: {
    generationIngredientId: number
  }
}

function parseLimit(rawValue?: string): number {
  const parsed = Number(rawValue)

  if (!Number.isFinite(parsed)) {
    return DEFAULT_EXPLORE_LIMIT
  }

  return Math.min(Math.max(Math.trunc(parsed), DEFAULT_EXPLORE_LIMIT), MAX_EXPLORE_LIMIT)
}

export default async function RecipesPage({
  params,
  searchParams,
}: RecipesPageProps) {
  const resolvedParams =
    params && typeof params === 'object' && 'then' in params
      ? await params
      : params
  const resolvedSearchParams =
    searchParams && typeof searchParams === 'object' && 'then' in searchParams
      ? await searchParams
      : searchParams

  const locale = normalizeLocale(resolvedParams?.locale)
  const exploreLimit = parseLimit(resolvedSearchParams?.limit)

  const recipesQuery = prisma.recipe.findMany({
    include: {
      recipeIngredients: {
        include: {
          ingredient: {
            select: ingredientSelect,
          },
        },
      },
    },
    orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
    take: exploreLimit,
  })

  const totalRecipesQuery = prisma.recipe.count()

  const ingredientUsageCountsQuery =
    prisma.recipeIngredient.groupBy({
      by: ['ingredientId'],
      orderBy: {
        ingredientId: 'asc',
      },
      _count: {
        ingredientId: true,
      },
    }) as unknown as Prisma.PrismaPromise<IngredientUsageCountRow[]>

  const generatedIngredientCountsQuery =
    prisma.recipe.groupBy({
      by: ['generationIngredientId'],
      orderBy: {
        generationIngredientId: 'asc',
      },
      where: {
        generationIngredientId: {
          not: null,
        },
      },
      _count: {
        generationIngredientId: true,
      },
    }) as unknown as Prisma.PrismaPromise<GeneratedIngredientCountRow[]>

  const [recipes, totalRecipes, ingredientUsageCounts, generatedIngredientCounts] =
    await prisma.$transaction([
      recipesQuery,
      totalRecipesQuery,
      ingredientUsageCountsQuery,
      generatedIngredientCountsQuery,
    ])

  const ingredientCountMap = new Map<number, number>()

  ingredientUsageCounts.forEach((item) => {
    const recipeCount = item._count?.ingredientId ?? 0
    ingredientCountMap.set(
      item.ingredientId,
      (ingredientCountMap.get(item.ingredientId) ?? 0) + recipeCount
    )
  })

  generatedIngredientCounts.forEach((item) => {
    if (typeof item.generationIngredientId !== 'number') {
      return
    }
    const recipeCount = item._count?.generationIngredientId ?? 0

    ingredientCountMap.set(
      item.generationIngredientId,
      (ingredientCountMap.get(item.generationIngredientId) ?? 0) + recipeCount
    )
  })

  const candidateIngredientIds = Array.from(ingredientCountMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 18)
    .map(([ingredientId]) => ingredientId)

  const topIngredients = candidateIngredientIds.length
    ? await prisma.ingredient.findMany({
        where: {
          id: {
            in: candidateIngredientIds,
          },
        },
        select: ingredientSelect,
      })
    : []

  const exploreIngredients = topIngredients
    .map((ingredient) => ({
      id: ingredient.id,
      name: localizeIngredientName(ingredient, locale),
      recipeCount: ingredientCountMap.get(ingredient.id) ?? 0,
    }))
    .sort((a, b) => {
      if (b.recipeCount !== a.recipeCount) {
        return b.recipeCount - a.recipeCount
      }
      return a.name.localeCompare(b.name)
    })
    .slice(0, 6)

  return (
    <RecipesPageClient
      exploreRecipes={localizeRecipes(recipes, locale)}
      exploreIngredients={exploreIngredients}
      exploreTotalCount={totalRecipes}
      exploreLimit={exploreLimit}
    />
  )
}
