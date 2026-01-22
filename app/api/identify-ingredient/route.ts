import { NextRequest, NextResponse } from 'next/server'
import type { Ingredient } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { localizeRecipes } from '@/lib/recipes'
import { resolveRequestLocale } from '@/lib/request-locale'
import type { GeminiIngredientResponse, RecipeWithIngredients } from '@/lib/types'
import { generateDraftRecipe } from '@/lib/ai/generateDraftRecipe'

export const runtime = 'nodejs'

const apiKey = process.env.GOOGLE_GEMINI_API_KEY
const geminiModel = process.env.GEMINI_MODEL ?? 'gemini-2.5-flash'
const MAX_RECIPES = 4
const MAX_DRAFT_GENERATION = 2
const MAX_EXISTING_RECIPES = 12
const PROMPT_VERSION = 'v1'
const CONTENT_STATUS_OFFICIAL = 'OFFICIAL'
const CONTENT_STATUS_DRAFT = 'DRAFT'
const JAPANESE_CHAR_PATTERN = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9faf]/
const MOJIBAKE_PATTERN = /[Ããâåæéèêëíìîïñóòôöúùûüýÿ]/

function repairMojibake(value?: string | null): string | undefined {
  if (!value) return undefined
  if (JAPANESE_CHAR_PATTERN.test(value)) return value
  if (!MOJIBAKE_PATTERN.test(value)) return value
  const repaired = Buffer.from(value, 'latin1').toString('utf8')
  return JAPANESE_CHAR_PATTERN.test(repaired) ? repaired : value
}

function expandTermVariants(value: string): string[] {
  const variants = new Set<string>()
  const trimmed = value.trim()
  if (!trimmed) {
    return []
  }

  const register = (term?: string) => {
    if (!term) return
    const normalized = term.trim()
    if (!normalized) return
    variants.add(normalized)
    variants.add(normalized.toLowerCase())
  }

  const nfkc = trimmed.normalize('NFKC')
  register(trimmed)
  register(nfkc)

  const noHyphen = trimmed.replace(/[-_]/g, ' ')
  register(noHyphen)
  const collapsed = noHyphen.replace(/\s+/g, ' ').trim()
  register(collapsed)

  const noSpace = trimmed.replace(/\s+/g, '')
  register(noSpace)

  const lower = trimmed.toLowerCase()
  if (lower.endsWith('ies')) {
    register(lower.slice(0, -3) + 'y')
  }
  if (lower.endsWith('es')) {
    register(lower.slice(0, -2))
  }
  if (lower.endsWith('s')) {
    register(lower.slice(0, -1))
  }

  const tokens = trimmed.split(/[\s,/]+/).map((token) => token.trim()).filter(Boolean)
  if (tokens.length > 1) {
    tokens.forEach((token) => {
      register(token)
      register(token.normalize('NFKC'))
    })
  }

  return Array.from(variants).filter(Boolean)
}

function buildCandidateSet(payload: GeminiIngredientResponse) {
  const candidates = new Set<string>()
  const push = (value?: string) => {
    if (!value) return
    expandTermVariants(value).forEach((variant) => candidates.add(variant))
  }

  push(payload.ingredientName)
  push(payload.ingredientNameJa)
  payload.alternatives?.forEach((alt) => push(alt))

  return candidates
}

async function findIngredientAndRecipes(
  candidates: Set<string>
): Promise<{ ingredient: Ingredient | null; recipes: RecipeWithIngredients[] }> {
  if (candidates.size === 0) {
    return { ingredient: null, recipes: [] }
  }

  const ingredients = await prisma.ingredient.findMany()
  const matched = ingredients.find((item: Ingredient) => {
    const names = [item.name, item.nameJa].filter(Boolean)
    const hasNameMatch = names.some((name) =>
      candidates.has(name.trim().toLowerCase())
    )
    if (hasNameMatch) return true
    return item.aliases.some((alias: string) =>
      candidates.has(alias.trim().toLowerCase())
    )
  })

  if (!matched) {
    return { ingredient: null, recipes: [] }
  }

  const recipes = await prisma.recipe.findMany({
    where: {
      recipeIngredients: {
        some: {
          ingredientId: matched.id,
        },
      },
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
              },
            },
        },
      },
    },
    take: MAX_RECIPES,
  })

  return { ingredient: matched, recipes }
}

async function fetchRecipesByIngredientId(
  ingredientId: number,
  excludeIds: number[]
) {
  return prisma.recipe.findMany({
    where: {
      ...(excludeIds.length ? { id: { notIn: excludeIds } } : {}),
      OR: [
        {
          recipeIngredients: {
            some: {
              ingredientId,
            },
          },
        },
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
              },
            },
        },
      },
    },
    take: MAX_EXISTING_RECIPES,
    orderBy: [{ updatedAt: 'desc' }],
  })
}

function splitRecipesByStatus(recipes: RecipeWithIngredients[]) {
  const official: RecipeWithIngredients[] = []
  const drafts: RecipeWithIngredients[] = []

  recipes.forEach((recipe) => {
    if (recipe.status === CONTENT_STATUS_DRAFT) {
      drafts.push(recipe)
      return
    }
    official.push(recipe)
  })

  return { official, drafts }
}

function dedupeRecipes(recipes: RecipeWithIngredients[]) {
  const seen = new Set<string>()
  const unique: RecipeWithIngredients[] = []

  for (const recipe of recipes) {
    const key =
      typeof recipe.id === 'number' || typeof recipe.id === 'string'
        ? `id:${recipe.id}`
        : `name:${recipe.name}`
    if (seen.has(key)) continue
    seen.add(key)
    unique.push(recipe)
  }

  return unique
}

async function fetchFallbackRecipes(limit: number, excludeIds: number[]) {
  if (limit <= 0) return []

  return prisma.recipe.findMany({
    where: {
      status: CONTENT_STATUS_OFFICIAL,
      ...(excludeIds.length ? { id: { notIn: excludeIds } } : {}),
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
              },
            },
        },
      },
    },
    take: limit,
    orderBy: [{ createdAt: 'desc' }],
  })
}

function resolveDraftPrimaryIngredient(
  draft: RecipeWithIngredients | null,
  targetName: string
) {
  if (!draft) return null
  const normalizedTarget = targetName.trim().toLowerCase()
  return (
    draft.recipeIngredients.find(
      (item) =>
        item.ingredient.name.trim().toLowerCase() === normalizedTarget
    )?.ingredient ?? draft.recipeIngredients[0]?.ingredient ?? null
  )
}

async function generateDraftRecipes({
  count,
  ingredientName,
  ingredientId,
  hints,
  locationHint,
  locale,
  apiKey,
  model,
  skipCache,
  dedupeRecipes,
}: {
  count: number
  ingredientName: string
  ingredientId?: number | null
  hints: string | null
  locationHint: string
  locale: 'en' | 'ja'
  apiKey: string
  model: string
  skipCache?: boolean
  dedupeRecipes?: RecipeWithIngredients[]
}) {
  const drafts: RecipeWithIngredients[] = []
  const dedupeCandidates = dedupeRecipes ? [...dedupeRecipes] : []
  for (let i = 0; i < count; i += 1) {
    const draft = await generateDraftRecipe({
      ingredientName,
      ingredientIds: ingredientId ? [ingredientId] : undefined,
      hints,
      locationHint,
      locale,
      promptVersion: PROMPT_VERSION,
      apiKey,
      model,
      skipCache,
      dedupeRecipes: dedupeCandidates,
    })
    if (draft) {
      drafts.push(draft)
      dedupeCandidates.push(draft)
    }
  }
  return drafts
}

export async function POST(request: NextRequest) {
  const requestStart = Date.now()
  try {
    const locale = await resolveRequestLocale(request)
    const isJapaneseLocale = locale === 'ja'
    const buildFallbackResponse = async (errorMessage: string, status = 500) => {
      const fallbackRecipes = await fetchFallbackRecipes(MAX_RECIPES, [])
      const localizedFallback = localizeRecipes(fallbackRecipes, locale)
      return NextResponse.json({
        error: errorMessage,
        ingredientName: null,
        ingredient: null,
        gemini: null,
        recipes: localizedFallback,
      }, { status })
    }

    if (!apiKey) {
      return buildFallbackResponse(
        'Gemini APIキーが設定されていません。',
        500
      )
    }

    const formData = await request.formData()
    const image = formData.get('image') as File | null
    const hints = formData.get('hints') as string | null
    const latitude = formData.get('latitude') as string | null
    const longitude = formData.get('longitude') as string | null

    if (!image) {
      return buildFallbackResponse(
        '画像が送信されていません。',
        400
      )
    }

    const bytes = await image.arrayBuffer()
    const base64Image = Buffer.from(bytes).toString('base64')

    const { GoogleGenerativeAI } = await import('@google/generative-ai')
    const genAI = new GoogleGenerativeAI(apiKey)
    const model = genAI.getGenerativeModel({ model: geminiModel })
    const locationHint =
      latitude && longitude
        ? `User location: Latitude ${latitude}, Longitude ${longitude}. Use this to infer regional ingredients common in this area.`
        : 'No location data provided.'

    const prompt = `You are an expert food ingredient identifier specializing in Southeast Asian and Malaysian ingredients.

Task: Identify the PRIMARY ingredient shown in this image.

${hints ? `User hints: ${hints}` : 'No additional user hints provided.'}
${locationHint}

Instructions:
1. Focus on the MAIN ingredient in the image (ignore background items or multiple ingredients)
2. Provide the most commonly used English name in lowercase
3. Provide the primary Japanese name (kanji or katakana) and, if possible, a romaji form
4. Include ALL possible alternative names (minimum 6 entries), especially:
   - Local/regional names (e.g., "kangkung", "bendi")
   - English variants (e.g., "lady's finger", "okra")
   - Plural/singular forms (e.g., "lady's fingers" and "lady's finger")
   - Common misspellings or alternative spellings
   - Japanese katakana names and translations (e.g., "ドリアン", "オクラ")
5. Confidence should be 0.8+ only if you're very certain
6. Provide BOTH English and Japanese visual descriptions (30-50 characters each) focusing on color, shape, and texture

Output ONLY valid JSON in this exact format:
{
  "ingredientName": "primary english name in lowercase",
  "ingredientNameJa": "ドリアン",
  "descriptionEn": "English description (30-50 characters)",
  "descriptionJa": "大きな棘のある果物、刺激臭、クリーミーな黄色の果肉",
  "confidence": 0.95,
  "alternatives": ["alternative1", "alternative2", "alternative3", "ドリアン"],
}

CRITICAL:
- Output ONLY the JSON object, no other text
- Include at least 3-5 alternatives for better matching
- All English names must be lowercase
- alternatives array must include both singular/plural forms if applicable`

    const result = await model.generateContent([
      {
        inlineData: {
          mimeType: image.type,
          data: base64Image,
        },
      },
      { text: prompt },
    ])

    const response = await result.response
    const text = response.text()

    const jsonMatch = text.match(/```json\s*([\s\S]*?)```/) || text.match(/\{[\s\S]*\}/)
    const jsonText = jsonMatch ? (jsonMatch[1] || jsonMatch[0]) : text

    let ingredientData: GeminiIngredientResponse
    try {
      ingredientData = JSON.parse(jsonText)
    } catch (parseError) {
      console.error('Gemini response parse error:', parseError, text)
      return buildFallbackResponse(
        'AIレスポンスの解析に失敗しました。もう一度お試しください。',
        502
      )
    }

    const repairedAlternatives = ingredientData.alternatives?.map((alt) =>
      repairMojibake(alt) ?? alt
    )
    const repairedIngredientData: GeminiIngredientResponse = {
      ...ingredientData,
      ingredientNameJa: repairMojibake(ingredientData.ingredientNameJa),
      descriptionJa: repairMojibake(ingredientData.descriptionJa),
      alternatives: repairedAlternatives,
    }

    const localizedDescription =
      isJapaneseLocale
        ? repairedIngredientData.descriptionJa ??
          repairedIngredientData.descriptionEn ??
          repairedIngredientData.description
        : repairedIngredientData.descriptionEn ??
          repairedIngredientData.descriptionJa ??
          repairedIngredientData.description

    const normalizedGeminiData: GeminiIngredientResponse = {
      ...repairedIngredientData,
      description: localizedDescription ?? repairedIngredientData.description,
    }

    const candidates = buildCandidateSet(normalizedGeminiData)
    const matchStart = Date.now()
    const { ingredient, recipes } = await findIngredientAndRecipes(candidates)
    const matchMs = Date.now() - matchStart
    console.info('[identify-ingredient] match lookup', {
      foundIngredient: !!ingredient,
      recipes: recipes.length,
      ms: matchMs,
    })
    const { official, drafts: existingDrafts } = splitRecipesByStatus(recipes)
    let collected = dedupeRecipes([...official, ...existingDrafts])

    if (ingredient) {
      const existingStart = Date.now()
      const excludeIds = collected
        .map((recipe) => (typeof recipe.id === 'number' ? recipe.id : null))
        .filter((value): value is number => value !== null)
      const moreRecipes = await fetchRecipesByIngredientId(
        ingredient.id,
        excludeIds
      )
      const existingMs = Date.now() - existingStart
      if (moreRecipes.length > 0) {
        collected = dedupeRecipes([...collected, ...moreRecipes])
      }
      console.info('[identify-ingredient] existing recipes lookup', {
        ingredientId: ingredient.id,
        fetched: moreRecipes.length,
        ms: existingMs,
      })
    }

    const need = Math.max(0, MAX_RECIPES - collected.length)
    console.info('[identify-ingredient] draft need', {
      need,
      collected: collected.length,
    })

  const generateCount = Math.min(need, MAX_DRAFT_GENERATION)
  const generateStart = Date.now()
  const generatedDrafts =
    generateCount > 0
      ? await generateDraftRecipes({
          count: generateCount,
          ingredientName: normalizedGeminiData.ingredientName,
          ingredientId: ingredient?.id,
          hints,
          locationHint,
          locale,
          apiKey,
          model: geminiModel,
          skipCache: true,
          dedupeRecipes: collected,
        })
      : []
    const generateMs = Date.now() - generateStart

    if (generatedDrafts.length > 0) {
      collected = dedupeRecipes([...collected, ...generatedDrafts])
    }

    console.info('[identify-ingredient] draft generated', {
      requested: generateCount,
      generated: generatedDrafts.length,
      ms: generateMs,
    })

    let recipesForResponse = collected
    if (recipesForResponse.length < MAX_RECIPES) {
      const excludeIds = recipesForResponse
        .map((recipe) => (typeof recipe.id === 'number' ? recipe.id : null))
        .filter((value): value is number => value !== null)
      const fallbackRecipes = await fetchFallbackRecipes(
        MAX_RECIPES - recipesForResponse.length,
        excludeIds
      )
      recipesForResponse = dedupeRecipes([
        ...recipesForResponse,
        ...fallbackRecipes,
      ])
    }

    recipesForResponse = recipesForResponse.slice(0, MAX_RECIPES)

    const resolvedIngredient =
      ingredient ??
      resolveDraftPrimaryIngredient(
        generatedDrafts[0] ?? null,
        normalizedGeminiData.ingredientName
      )

    const localizedRecipes = localizeRecipes(recipesForResponse, locale)

    return NextResponse.json({
      ingredientName:
        resolvedIngredient?.name ?? normalizedGeminiData.ingredientName,
      ingredient: resolvedIngredient,
      gemini: normalizedGeminiData,
      recipes: localizedRecipes,
    })
  } catch (error) {
    console.error('Gemini API error:', error)
    const locale = await resolveRequestLocale(request)
    const fallbackRecipes = await fetchFallbackRecipes(MAX_RECIPES, [])
    const localizedFallback = localizeRecipes(fallbackRecipes, locale)
    return NextResponse.json({
      error: '食材の特定に失敗しました。もう一度お試しください。',
      ingredientName: null,
      ingredient: null,
      gemini: null,
      recipes: localizedFallback,
    }, { status: 500 })
  } finally {
    const requestMs = Date.now() - requestStart
    console.info('[identify-ingredient] request finished', { ms: requestMs })
  }
}


