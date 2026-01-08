import type {
  LocalizedRecipe,
  RecipeWithIngredients,
  SupportedLocale,
  ContentStatus,
  ImageStatus,
} from './types'

export const DEFAULT_LOCALE: SupportedLocale = 'en'
const JAPANESE_CHAR_PATTERN = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9faf]/

function findJapaneseAlias(aliases?: string[] | null) {
  if (!aliases || aliases.length === 0) return undefined
  return aliases.find((alias) => JAPANESE_CHAR_PATTERN.test(alias))
}

export function localizeIngredientName(
  ingredient: {
    name: string
    nameEn?: string | null
    nameJa?: string | null
    aliases?: string[] | null
  },
  locale: SupportedLocale
) {
  const nameEn = ingredient.nameEn || ingredient.name
  const nameJa =
    ingredient.nameJa || findJapaneseAlias(ingredient.aliases) || ''
  if (locale === 'ja') {
    return nameJa || nameEn || ingredient.name
  }
  return nameEn || ingredient.name || nameJa
}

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
    status = 'OFFICIAL' as ContentStatus,
    generationMetadata = null,
    imagePrompt = null,
    imageStatus = 'NONE' as ImageStatus,
    imageError = null,
    imageGeneratedAt = null,
    recipeIngredients,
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

  const localizedIngredients = recipeIngredients?.map((item) => {
    const note = item.note
    const localizedName = localizeIngredientName(item.ingredient, locale)
    if (!note || !note.includes('||')) {
      return {
        ...item,
        ingredient: { ...item.ingredient, name: localizedName },
      }
    }
    const [enNote, jaNote] = note.split('||')
    return {
      ...item,
      ingredient: { ...item.ingredient, name: localizedName },
      note: isJa ? (jaNote || enNote) : (enNote || jaNote),
    }
  })

  return {
    ...rest,
    recipeIngredients: localizedIngredients ?? recipeIngredients,
    status,
    generationMetadata: generationMetadata ?? null,
    imagePrompt: imagePrompt ?? null,
    imageStatus,
    imageError: imageError ?? null,
    imageGeneratedAt: imageGeneratedAt ?? null,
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
