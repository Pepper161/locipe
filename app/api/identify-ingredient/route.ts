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
    const normalizedName = item.name.trim().toLowerCase()
    if (candidates.has(normalizedName)) return true
    return item.aliases.some((alias: string) => candidates.has(alias.trim().toLowerCase()))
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
              aliases: true,
              imageUrl: true,
            },
          },
        },
      },
    },
    take: 4,
  })

  return { ingredient: matched, recipes }
}

export async function POST(request: NextRequest) {
  try {
    if (!apiKey) {
      return NextResponse.json(
        { error: 'Gemini APIキーが設定されていません' },
        { status: 500 }
      )
    }

    const locale = await resolveRequestLocale(request)
    const isJapaneseLocale = locale === 'ja'
    const formData = await request.formData()
    const image = formData.get('image') as File | null
    const hints = formData.get('hints') as string | null
    const latitude = formData.get('latitude') as string | null
    const longitude = formData.get('longitude') as string | null

    if (!image) {
      return NextResponse.json(
        { error: '画像がアップロードされていません' },
        { status: 400 }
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
   - Japanese katakana names and translations (e.g., "オクラ", "okura")
5. Confidence should be 0.8+ only if you're very certain
6. Provide BOTH English and Japanese visual descriptions (30-50 characters each) focusing on color, shape, and texture

Output ONLY valid JSON in this exact format:
{
  "ingredientName": "primary english name in lowercase",
  "ingredientNameJa": "日本語名",
  "descriptionEn": "English description (30-50 characters)",
  "descriptionJa": "日本語の説明（30〜50文字）",
  "confidence": 0.95,
  "alternatives": ["alternative1", "alternative2", "alternative3", "カタカナ名"],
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
      return NextResponse.json(
        { error: 'AIレスポンスの解析に失敗しました。もう一度お試しください。' },
        { status: 502 }
      )
    }

    const localizedDescription =
      isJapaneseLocale
        ? ingredientData.descriptionJa ??
        ingredientData.descriptionEn ??
        ingredientData.description
        : ingredientData.descriptionEn ??
        ingredientData.descriptionJa ??
        ingredientData.description

    const normalizedGeminiData: GeminiIngredientResponse = {
      ...ingredientData,
      description: localizedDescription ?? ingredientData.description,
    }

    const candidates = buildCandidateSet(normalizedGeminiData)
    const { ingredient, recipes } = await findIngredientAndRecipes(candidates)

    let recipesForResponse: RecipeWithIngredients[] = recipes
    let resolvedIngredient: Ingredient | null = ingredient

    if (recipes.length === 0) {
      const draftRecipe = await generateDraftRecipe({
        ingredientName: normalizedGeminiData.ingredientName,
        hints,
        locationHint,
        apiKey,
        model: geminiModel,
      })

      if (draftRecipe) {
        recipesForResponse = [draftRecipe]
        const draftPrimaryIngredient =
          draftRecipe.recipeIngredients.find(
            (item) =>
              item.ingredient.name.trim().toLowerCase() ===
              normalizedGeminiData.ingredientName.trim().toLowerCase()
          )?.ingredient ?? draftRecipe.recipeIngredients[0]?.ingredient

        resolvedIngredient = (resolvedIngredient ?? draftPrimaryIngredient ?? null) as Ingredient | null
      }
    }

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
    return NextResponse.json(
      { error: '食材の識別に失敗しました。もう一度お試しください。' },
      { status: 500 }
    )
  }
}
