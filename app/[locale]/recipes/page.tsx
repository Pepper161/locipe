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

  const [recipes, totalRecipes, ingredientSourceRecipes] = await Promise.all([
    prisma.recipe.findMany({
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
    }),
    prisma.recipe.count(),
    prisma.recipe.findMany({
      select: {
        generationIngredient: {
          select: ingredientSelect,
        },
        recipeIngredients: {
          include: {
            ingredient: {
              select: ingredientSelect,
            },
          },
        },
      },
    }),
  ])

  const ingredientMap = new Map<number, { id: number; name: string; recipeCount: number }>()

  ingredientSourceRecipes.forEach((recipe) => {
    const seenInRecipe = new Set<number>()

    if (recipe.generationIngredient) {
      seenInRecipe.add(recipe.generationIngredient.id)
      ingredientMap.set(recipe.generationIngredient.id, {
        id: recipe.generationIngredient.id,
        name: localizeIngredientName(recipe.generationIngredient, locale),
        recipeCount:
          (ingredientMap.get(recipe.generationIngredient.id)?.recipeCount ?? 0) + 1,
      })
    }

    recipe.recipeIngredients.forEach(({ ingredient }) => {
      if (seenInRecipe.has(ingredient.id)) {
        return
      }
      seenInRecipe.add(ingredient.id)
      const existing = ingredientMap.get(ingredient.id)
      const localizedName = localizeIngredientName(ingredient, locale)

      if (existing) {
        existing.recipeCount += 1
        return
      }

      ingredientMap.set(ingredient.id, {
        id: ingredient.id,
        name: localizedName,
        recipeCount: 1,
      })
    })
  })

  const exploreIngredients = Array.from(ingredientMap.values())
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
