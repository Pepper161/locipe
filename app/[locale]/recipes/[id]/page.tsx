import { notFound } from 'next/navigation'

import { RecipeDetailClient } from '@/components/recipe-detail-client'
import { prisma } from '@/lib/prisma'
import { localizeRecipe, normalizeLocale } from '@/lib/recipes'

type RecipePageProps = {
  params: { locale: string; id: string } | Promise<{ locale: string; id: string }>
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

async function resolveParams(
  params: RecipePageProps['params']
): Promise<{ locale: string; id: string }> {
  if (
    params &&
    typeof params === 'object' &&
    'then' in params &&
    typeof (params as Promise<{ locale: string; id: string }>).then === 'function'
  ) {
    return await params
  }

  return params
}

export default async function RecipeDetailPage({ params }: RecipePageProps) {
  const resolvedParams = await resolveParams(params)
  const locale = normalizeLocale(resolvedParams.locale)
  const recipeId = Number(resolvedParams.id)

  if (!Number.isFinite(recipeId)) {
    notFound()
  }

  const recipe = await prisma.recipe.findUnique({
    where: { id: recipeId },
    include: {
      recipeIngredients: {
        include: {
          ingredient: {
            select: ingredientSelect,
          },
        },
        orderBy: {
          ingredient: {
            name: 'asc',
          },
        },
      },
    },
  })

  if (!recipe) {
    notFound()
  }

  return <RecipeDetailClient recipe={localizeRecipe(recipe, locale)} />
}
