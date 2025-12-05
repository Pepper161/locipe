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
  const {
    name,
    description,
    instructions,
    nameEn,
    nameJa,
    descriptionEn,
    descriptionJa,
    instructionsEn,
    instructionsJa,
    ...rest
  } = recipe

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
