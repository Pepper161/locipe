import { RecipesPageClient } from '@/components/recipes-page-client'
import { prisma } from '@/lib/prisma'
import { localizeIngredientName, localizeRecipes, normalizeLocale } from '@/lib/recipes'

type RecipesPageProps = {
  params: { locale: string } | Promise<{ locale: string }>
}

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

export default async function RecipesPage({ params }: RecipesPageProps) {
  const resolvedParams =
    params && typeof params === 'object' && 'then' in params
      ? await params
      : params

  const locale = normalizeLocale(resolvedParams?.locale)

  const [recipes, totalRecipes] = await Promise.all([
    prisma.recipe.findMany({
      where: { status: 'OFFICIAL' },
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
      take: 8,
    }),
    prisma.recipe.count({
      where: { status: 'OFFICIAL' },
    }),
  ])

  const ingredientMap = new Map<number, { id: number; name: string; recipeCount: number }>()

  recipes.forEach((recipe) => {
    const seenInRecipe = new Set<number>()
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
    />
  )
}
