import type {
  LocalizedRecipe,
  RecipeWithIngredients,
  SupportedLocale,
} from './types'

export const DEFAULT_LOCALE: SupportedLocale = 'en'

export function normalizeLocale(value?: string | null): SupportedLocale {
  if (value === 'ja') {
    return 'ja'
  }
  return 'en'
}

export function localizeRecipe(
  recipe: RecipeWithIngredients,
  locale: SupportedLocale
): LocalizedRecipe {
  const { name, description, instructions, ...rest } = recipe
  const recipeAny = recipe as Record<string, unknown>
  const nameEn = typeof recipeAny.nameEn === 'string' ? recipeAny.nameEn : undefined
  const nameJa = typeof recipeAny.nameJa === 'string' ? recipeAny.nameJa : undefined
  const descriptionEn =
    typeof recipeAny.descriptionEn === 'string' ? recipeAny.descriptionEn : undefined
  const descriptionJa =
    typeof recipeAny.descriptionJa === 'string' ? recipeAny.descriptionJa : undefined
  const instructionsEn =
    typeof recipeAny.instructionsEn === 'string' ? recipeAny.instructionsEn : undefined
  const instructionsJa =
    typeof recipeAny.instructionsJa === 'string' ? recipeAny.instructionsJa : undefined

  const isJa = locale === 'ja'
  const localizedName = isJa ? nameJa || name : nameEn || name
  const localizedDescription = isJa
    ? descriptionJa ?? description
    : descriptionEn ?? description
  const localizedInstructions = isJa
    ? instructionsJa || instructions
    : instructionsEn || instructions

  return {
    ...rest,
    name: localizedName,
    description: localizedDescription ?? null,
    instructions: localizedInstructions,
  }
}

export function localizeRecipes(
  recipes: RecipeWithIngredients[],
  locale: SupportedLocale
): LocalizedRecipe[] {
  return recipes.map((recipe) => localizeRecipe(recipe, locale))
}
