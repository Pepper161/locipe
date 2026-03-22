import type { Prisma } from '@prisma/client'

import type { ImageStatus, SupportedLocale } from '@/lib/types'

export const recipeSummarySelect = {
  id: true,
  name: true,
  nameJa: true,
  description: true,
  descriptionJa: true,
  region: true,
  spiceLevel: true,
  baseServings: true,
  imageUrl: true,
  imageStatus: true,
  createdAt: true,
  updatedAt: true,
  _count: {
    select: {
      recipeIngredients: true,
    },
  },
} satisfies Prisma.RecipeSelect

export type RecipeSummaryRecord = Prisma.RecipeGetPayload<{
  select: typeof recipeSummarySelect
}>

export type LocalizedRecipeSummary = {
  id: number
  name: string
  description: string | null
  region: string | null
  spiceLevel: number
  baseServings: number
  imageUrl: string | null
  imageStatus: ImageStatus
  ingredientCount: number
  createdAt: Date | string
  updatedAt: Date | string
}

export function localizeRecipeSummary(
  recipe: RecipeSummaryRecord,
  locale: SupportedLocale
): LocalizedRecipeSummary {
  const isJa = locale === 'ja'

  return {
    id: recipe.id,
    name: isJa ? recipe.nameJa || recipe.name : recipe.name,
    description: isJa
      ? recipe.descriptionJa ?? recipe.description
      : recipe.description,
    region: recipe.region ?? null,
    spiceLevel: recipe.spiceLevel,
    baseServings: recipe.baseServings,
    imageUrl: recipe.imageUrl ?? null,
    imageStatus: (recipe.imageStatus ?? 'NONE') as ImageStatus,
    ingredientCount: recipe._count.recipeIngredients,
    createdAt: recipe.createdAt,
    updatedAt: recipe.updatedAt,
  }
}

export function localizeRecipeSummaries(
  recipes: RecipeSummaryRecord[],
  locale: SupportedLocale
) {
  return recipes.map((recipe) => localizeRecipeSummary(recipe, locale))
}
