import type { Prisma } from '@prisma/client'
import { unstable_cache } from 'next/cache'

import { RecipesPageClient } from '@/components/recipes-page-client'
import { findRecipesByIngredientTerms } from '@/lib/ingredients'
import { prisma } from '@/lib/prisma'
import {
  localizeRecipeSummaries,
  recipeSummarySelect,
  type LocalizedRecipeSummary,
} from '@/lib/recipe-summary'
import { localizeIngredientName, normalizeLocale } from '@/lib/recipes'
import type { SupportedLocale } from '@/lib/types'

type RecipesPageProps = {
  params: { locale: string } | Promise<{ locale: string }>
  searchParams?:
    | { ingredient?: string; limit?: string }
    | Promise<{ ingredient?: string; limit?: string }>
}

export const revalidate = 300

const DEFAULT_EXPLORE_LIMIT = 8
const MAX_EXPLORE_LIMIT = 24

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

type ExploreIngredientSummary = {
  id: number
  name: string
  nameJa: string | null
  aliases: string[] | null
  recipeCount: number
}

function parseLimit(rawValue?: string): number {
  const parsed = Number(rawValue)

  if (!Number.isFinite(parsed)) {
    return DEFAULT_EXPLORE_LIMIT
  }

  return Math.min(Math.max(Math.trunc(parsed), DEFAULT_EXPLORE_LIMIT), MAX_EXPLORE_LIMIT)
}

const getCachedExploreRecipes = unstable_cache(
  async (
    limit: number,
    locale: SupportedLocale
  ): Promise<{ recipes: LocalizedRecipeSummary[]; totalCount: number }> => {
    const [recipes, totalCount] = await prisma.$transaction([
      prisma.recipe.findMany({
        select: recipeSummarySelect,
        orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
        take: limit,
      }),
      prisma.recipe.count(),
    ])

    return {
      recipes: localizeRecipeSummaries(recipes, locale),
      totalCount,
    }
  },
  ['explore-recipes'],
  { revalidate: 300 }
)

const getCachedIngredientSearch = unstable_cache(
  async (
    ingredientQuery: string,
    limit: number,
    locale: SupportedLocale
  ): Promise<{
    recipes: LocalizedRecipeSummary[]
    totalCount: number
    hasMore: boolean
  }> => {
    const { recipes, totalCount } = await findRecipesByIngredientTerms(
      [ingredientQuery],
      limit,
      locale
    )

    return {
      recipes,
      totalCount,
      hasMore: totalCount > recipes.length,
    }
  },
  ['ingredient-search'],
  { revalidate: 300 }
)

const getCachedExploreIngredientSummary = unstable_cache(
  async (): Promise<ExploreIngredientSummary[]> => {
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

    const [ingredientUsageCounts, generatedIngredientCounts] = await prisma.$transaction([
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

    if (candidateIngredientIds.length === 0) {
      return []
    }

    const topIngredients = await prisma.ingredient.findMany({
      where: {
        id: {
          in: candidateIngredientIds,
        },
      },
      select: {
        id: true,
        name: true,
        nameJa: true,
        aliases: true,
      },
    })

    return topIngredients
      .map((ingredient) => ({
        id: ingredient.id,
        name: ingredient.name,
        nameJa: ingredient.nameJa ?? null,
        aliases: ingredient.aliases ?? null,
        recipeCount: ingredientCountMap.get(ingredient.id) ?? 0,
      }))
      .sort((a, b) => {
        if (b.recipeCount !== a.recipeCount) {
          return b.recipeCount - a.recipeCount
        }
        return a.name.localeCompare(b.name)
      })
      .slice(0, 6)
  },
  ['explore-ingredient-summary'],
  { revalidate: 300 }
)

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
  const ingredientQuery = resolvedSearchParams?.ingredient?.trim()

  const exploreIngredientSummary = ingredientQuery
    ? []
    : await getCachedExploreIngredientSummary()

  if (ingredientQuery) {
    const searchResult = await getCachedIngredientSearch(
      ingredientQuery,
      exploreLimit,
      locale
    )

    return (
      <RecipesPageClient
        exploreRecipes={[]}
        exploreIngredients={[]}
        exploreTotalCount={0}
        exploreLimit={exploreLimit}
        searchRecipes={searchResult.recipes}
        searchTotalCount={searchResult.totalCount}
        searchHasMore={searchResult.hasMore}
      />
    )
  }

  const [{ recipes, totalCount: totalRecipes }] = await Promise.all([
    getCachedExploreRecipes(exploreLimit, locale),
  ])

  const exploreIngredients = exploreIngredientSummary
    .map((ingredient) => ({
      id: ingredient.id,
      name: localizeIngredientName(ingredient, locale),
      recipeCount: ingredient.recipeCount,
    }))

  return (
    <RecipesPageClient
      exploreRecipes={recipes}
      exploreIngredients={exploreIngredients}
      exploreTotalCount={totalRecipes}
      exploreLimit={exploreLimit}
      searchRecipes={[]}
      searchTotalCount={0}
      searchHasMore={false}
    />
  )
}
