import { NextRequest, NextResponse, after } from 'next/server'
import type { Ingredient } from '@prisma/client'
import { randomUUID } from 'crypto'
import { prisma } from '@/lib/prisma'
import { localizeRecipes } from '@/lib/recipes'
import {
  invalidateIngredientCache,
  normalizeIngredientLabel,
  resolveIngredientByLabels,
} from '@/lib/ingredients'
import { resolveRequestLocale } from '@/lib/request-locale'
import type { GeminiIngredientResponse, RecipeWithIngredients } from '@/lib/types'
import { generateDraftRecipe } from '@/lib/ai/generateDraftRecipe'
import {
  countRecipesByGenerationRequest,
  findOrCreateGenerationRequest,
} from '@/lib/generation-request'

export const runtime = 'nodejs'

const apiKey = process.env.GOOGLE_GEMINI_API_KEY
const geminiModel = process.env.GEMINI_MODEL ?? 'gemini-2.5-flash'
const MAX_RECIPES = 4
const MAX_EXISTING_RECIPES = 12
const MAX_BACKGROUND_ATTEMPTS = 8
const PROMPT_VERSION = 'v1'
const CONTENT_STATUS_OFFICIAL = 'OFFICIAL'
const CONTENT_STATUS_DRAFT = 'DRAFT'
const JAPANESE_CHAR_PATTERN = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9faf]/
const MOJIBAKE_PATTERN = /[Ããâåæéèêëíìîïñóòôöúùûüýÿ]/

type ApiErrorCode =
  | 'BAD_REQUEST'
  | 'AI_FAILED'
  | 'INGREDIENT_NOT_FOUND'
  | 'INTERNAL'

function buildErrorPayload(
  code: ApiErrorCode,
  message: string,
  details?: Record<string, unknown>
) {
  const requestId = randomUUID()
  console.error('[identify-ingredient] error', {
    requestId,
    code,
    message,
    details,
  })
  return {
    ok: false,
    error: {
      code,
      message,
      details,
      requestId,
    },
  }
}

function repairMojibake(value?: string | null): string | undefined {
  if (!value) return undefined
  if (JAPANESE_CHAR_PATTERN.test(value)) return value
  if (!MOJIBAKE_PATTERN.test(value)) return value
  const repaired = Buffer.from(value, 'latin1').toString('utf8')
  return JAPANESE_CHAR_PATTERN.test(repaired) ? repaired : value
}

function normalizeJapaneseIngredientName(
  value?: string | null
): string | undefined {
  if (!value) return undefined
  return value.replace(/連根/g, '蓮根')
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

  const tokens = trimmed.split(/[,/]+/).map((token) => token.trim()).filter(Boolean)
  if (tokens.length > 1) {
    tokens.forEach((token) => {
      register(token)
      register(token.normalize('NFKC'))
    })
  }

  return Array.from(variants).filter(Boolean)
}

type PersistAliasPhrase = string & { readonly __brand: 'PersistAliasPhrase' }
type PersistAliasPhrases = PersistAliasPhrase[]

// Manual check (API-first, no tools required):
// - POST /api/identify-ingredient with `hints="red onion"` (image: red onion).
//   - Observe response: `ingredientId` is stable across 2 calls, `ingredient` is not null.
//   - Observe response: `generationPending` is false when enough recipes exist.
//   - Observe logs: "[identify-ingredient] match lookup", "[identify-ingredient] draft need" (need/baseCount).
// - POST /api/identify-ingredient with `hints="lady's finger"` (image: okra).
//   - Observe response: ingredient matches okra (name/ID), and second call should match without drift.
// Observability points (pass criteria):
// - Response: `ingredientId`, `ingredient.name`, `generationPending`.
// - Logs: "[identify-ingredient] match lookup", "[identify-ingredient] draft need",
//   and (if generation runs) "[identify-ingredient] draft generated (after)".
// Optional: DB inspection (Prisma Studio) can confirm aliases, but is not required.
// curl examples (replace BASE_URL and image paths):
// - red onion: curl -X POST BASE_URL/api/identify-ingredient -F "image=@./tmp/red-onion.jpg" -F "hints=red onion"
// - lady's finger: curl -X POST BASE_URL/api/identify-ingredient -F "image=@./tmp/okra.jpg" -F "hints=lady's finger"
// - seed>=4: curl -X POST BASE_URL/api/identify-ingredient -F "image=@./tmp/known-ingredient.jpg" -F "hints=known ingredient"
function collectAliasPhrases(payload: GeminiIngredientResponse): PersistAliasPhrases {
  return [
    payload.ingredientName,
    payload.ingredientNameJa,
    ...(payload.alternatives ?? []),
  ]
    .filter((value): value is string => Boolean(value))
    .map((value) => value.trim())
    .filter((value): value is string => Boolean(value))
    // Persist phrases only (no token splits); empty strings already removed above.
    .map((value) => value as PersistAliasPhrase)
}

function buildCandidateSets(payload: GeminiIngredientResponse) {
  const matchCandidates = new Set<string>()
  const persistAliasPhrases = new Set<PersistAliasPhrase>()
  const aliasPhrasesOnly = collectAliasPhrases(payload)

  aliasPhrasesOnly.forEach((value) => {
    persistAliasPhrases.add(value)
    expandTermVariants(value).forEach((variant) => matchCandidates.add(variant))
  })

  return { matchCandidates, persistAliasPhrases }
}

async function findIngredientAndRecipes(
  matchCandidates: Set<string>,
  persistAliasPhrases: Set<PersistAliasPhrase>
): Promise<{ ingredient: Ingredient | null; recipes: RecipeWithIngredients[] }> {
  if (matchCandidates.size === 0) {
    return { ingredient: null, recipes: [] }
  }

  const labels = Array.from(matchCandidates)
  const matched = await resolveIngredientByLabels(labels)

  if (!matched) {
    return { ingredient: null, recipes: [] }
  }

  // Persist phrase-level aliases only; never pass tokenized candidates here.
  await updateIngredientAliases(matched, Array.from(persistAliasPhrases))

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
                imageStatus: true,
                imageError: true,
                imageGeneratedAt: true,
              },
            },
        },
      },
    },
    take: MAX_RECIPES,
  })

  return { ingredient: matched, recipes }
}

async function createIngredientFromCandidates(
  geminiData: GeminiIngredientResponse
) {
  const primaryName = (geminiData.ingredientName || '').trim()
  if (!primaryName) {
    throw new Error('Ingredient name missing from Gemini response')
  }
  const nameJa = geminiData.ingredientNameJa?.trim() || ''
  const aliases = collectAliasPhrases(geminiData)

  const created = await prisma.ingredient.create({
    data: {
      name: primaryName.toLowerCase(),
      nameJa,
      aliases,
      status: CONTENT_STATUS_DRAFT,
    },
  })
  invalidateIngredientCache()
  return created
}

async function updateIngredientAliases(
  ingredient: Ingredient,
  aliasPhrasesOnly: PersistAliasPhrases
) {
  const existing = new Map<string, string>()
  const seedValues = [
    ingredient.name,
    ingredient.nameJa ?? '',
    ...(ingredient.aliases ?? []),
  ].filter(Boolean)

  seedValues.forEach((value) => {
    const normalized = normalizeIngredientLabel(value)
    if (!normalized) return
    if (!existing.has(normalized)) {
      existing.set(normalized, value.trim())
    }
  })

  const additions: string[] = []
  aliasPhrasesOnly.forEach((value) => {
    if (!value) return
    const trimmed = value.trim()
    if (!trimmed) return
    const normalized = normalizeIngredientLabel(trimmed)
    if (!normalized || existing.has(normalized)) return
    existing.set(normalized, trimmed)
    additions.push(trimmed)
  })

  if (additions.length === 0) return

  const nextAliases = Array.from(existing.values()).filter(Boolean)
  await prisma.ingredient.update({
    where: { id: ingredient.id },
    data: { aliases: nextAliases },
  })
  invalidateIngredientCache()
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
                imageStatus: true,
                imageError: true,
                imageGeneratedAt: true,
              },
            },
        },
      },
    },
    take: MAX_EXISTING_RECIPES,
    orderBy: [{ updatedAt: 'desc' }],
  })
}

async function countRecipesForIngredient(
  ingredientId: number,
  generationRequestId?: number | null
) {
  return prisma.recipe.count({
    where: {
      OR: [
        { recipeIngredients: { some: { ingredientId } } },
        { generationIngredientId: ingredientId },
        ...(generationRequestId ? [{ generationRequestId }] : []),
      ],
    },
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
                imageStatus: true,
                imageError: true,
                imageGeneratedAt: true,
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

export async function POST(request: NextRequest) {
  const requestStart = Date.now()
  try {
    const locale = await resolveRequestLocale(request)
    const isJapaneseLocale = locale === 'ja'
    const buildFallbackResponse = async (
      code: ApiErrorCode,
      errorMessage: string,
      status = 500,
      details?: Record<string, unknown>
    ) => {
      const fallbackRecipes = await fetchFallbackRecipes(MAX_RECIPES, [])
      const localizedFallback = localizeRecipes(fallbackRecipes, locale)
      const errorPayload = buildErrorPayload(code, errorMessage, details)
      return NextResponse.json({
        ...errorPayload,
        errorMessage,
        ingredientName: null,
        ingredient: null,
        ingredientId: null,
        generationRequestId: null,
        generationPending: false,
        gemini: null,
        recipes: localizedFallback,
      }, { status })
    }

    if (!apiKey) {
      return buildFallbackResponse(
        'AI_FAILED',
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
        'BAD_REQUEST',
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
        'AI_FAILED',
        'AIレスポンスの解析に失敗しました。もう一度お試しください。',
        502,
        { parseError: String(parseError) }
      )
    }

    const repairedAlternatives = ingredientData.alternatives?.map((alt) =>
      normalizeJapaneseIngredientName(repairMojibake(alt) ?? alt) ?? alt
    )
    const repairedIngredientData: GeminiIngredientResponse = {
      ...ingredientData,
      ingredientNameJa: normalizeJapaneseIngredientName(
        repairMojibake(ingredientData.ingredientNameJa)
      ),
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

    const { matchCandidates, persistAliasPhrases } =
      buildCandidateSets(normalizedGeminiData)
    const matchStart = Date.now()
    const { ingredient, recipes } = await findIngredientAndRecipes(
      matchCandidates,
      persistAliasPhrases
    )
    const matchMs = Date.now() - matchStart
    console.info('[identify-ingredient] match lookup', {
      foundIngredient: !!ingredient,
      recipes: recipes.length,
      ms: matchMs,
    })
    const resolvedIngredient =
      ingredient ?? (await createIngredientFromCandidates(normalizedGeminiData))
    const { official, drafts: existingDrafts } = splitRecipesByStatus(recipes)
    let collected = dedupeRecipes([...official, ...existingDrafts])
    if (!ingredient) {
      collected = []
    }

    if (ingredient) {
      const existingStart = Date.now()
      const excludeIds = collected
        .map((recipe) => (typeof recipe.id === 'number' ? recipe.id : null))
        .filter((value): value is number => value !== null)
      const moreRecipes = await fetchRecipesByIngredientId(
        resolvedIngredient.id,
        excludeIds
      )
      const existingMs = Date.now() - existingStart
      if (moreRecipes.length > 0) {
        collected = dedupeRecipes([...collected, ...moreRecipes])
      }
      console.info('[identify-ingredient] existing recipes lookup', {
        ingredientId: resolvedIngredient.id,
        fetched: moreRecipes.length,
        ms: existingMs,
      })
    }

    let generationBaseCount = collected.length
    let generationRequestId: number | null = null
    if (resolvedIngredient) {
      const requestStart = Date.now()
      const request = await findOrCreateGenerationRequest({
        ingredientIds: [resolvedIngredient.id],
        locale,
        region: null,
        promptVersion: PROMPT_VERSION,
        params: {
          ingredientName: normalizedGeminiData.ingredientName,
          hints: hints ?? null,
          locationHint,
          promptVersion: PROMPT_VERSION,
        },
      })
      generationRequestId = request.id
      const requestCount = await countRecipesByGenerationRequest(request.id)
      const legacyCount = await prisma.recipe.count({
        where: {
          generationIngredientId: resolvedIngredient.id,
          generationRequestId: null,
        },
      })
      generationBaseCount = Math.max(collected.length, requestCount, legacyCount)
      console.info('[identify-ingredient] generation request lookup', {
        requestId: request.id,
        requestCount,
        legacyCount,
        baseCount: generationBaseCount,
        ms: Date.now() - requestStart,
      })
    }

    // If we already have enough recipes, do not trigger generation.
    const need = Math.max(0, MAX_RECIPES - generationBaseCount)
    console.info('[identify-ingredient] draft need', {
      need,
      baseCount: generationBaseCount,
      collected: collected.length,
      generationRequestId,
    })

    const generationPending = need > 0
    // Manual check: use API-first steps above for alias and generation validation.
    if (generationPending && resolvedIngredient) {
      after(async () => {
        const generateStart = Date.now()
        let attempts = 0
        let generated = 0
        try {
          while (attempts < MAX_BACKGROUND_ATTEMPTS) {
            const currentCount = await countRecipesForIngredient(
              resolvedIngredient.id,
              generationRequestId
            )
            if (currentCount >= MAX_RECIPES) {
              break
            }

            attempts += 1
            const existing = await fetchRecipesByIngredientId(
              resolvedIngredient.id,
              []
            )
            const draft = await generateDraftRecipe({
              ingredientName: normalizedGeminiData.ingredientName,
              ingredientIds: [resolvedIngredient.id],
              hints,
              locationHint,
              locale,
              promptVersion: PROMPT_VERSION,
              apiKey,
              model: geminiModel,
              skipCache: true,
              dedupeRecipes: existing,
            })

            if (draft) {
              generated += 1
            } else {
              console.info('[identify-ingredient] draft generation skipped', {
                attempt: attempts,
                currentCount,
              })
            }
          }

          console.info('[identify-ingredient] draft generated (after)', {
            requested: Math.min(need, MAX_RECIPES),
            generated,
            attempts,
            ms: Date.now() - generateStart,
          })
        } catch (error) {
          console.error('[identify-ingredient] draft generation failed (after)', error)
        }
      })
    }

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

    const finalIngredient =
      resolvedIngredient ??
      resolveDraftPrimaryIngredient(
        null,
        normalizedGeminiData.ingredientName
      )

    const localizedRecipes = localizeRecipes(recipesForResponse, locale)

    return NextResponse.json({
      ok: true,
      ingredientName:
        finalIngredient?.name ?? normalizedGeminiData.ingredientName,
      ingredient: finalIngredient,
      ingredientId: finalIngredient?.id ?? null,
      generationRequestId: generationRequestId ?? null,
      generationPending,
      gemini: normalizedGeminiData,
      recipes: localizedRecipes,
    })
  } catch (error) {
    console.error('Gemini API error:', error)
    const locale = await resolveRequestLocale(request)
    const fallbackRecipes = await fetchFallbackRecipes(MAX_RECIPES, [])
    const localizedFallback = localizeRecipes(fallbackRecipes, locale)
    const errorPayload = buildErrorPayload(
      'INTERNAL',
      '食材の特定に失敗しました。もう一度お試しください。'
    )
    return NextResponse.json({
      ...errorPayload,
      ingredientName: null,
      ingredient: null,
      ingredientId: null,
      generationRequestId: null,
      generationPending: false,
      gemini: null,
      recipes: localizedFallback,
    }, { status: 500 })
  } finally {
    const requestMs = Date.now() - requestStart
    console.info('[identify-ingredient] request finished', { ms: requestMs })
  }
}


