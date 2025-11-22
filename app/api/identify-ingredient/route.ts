import { NextRequest, NextResponse } from 'next/server'
import type { Ingredient } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import type { GeminiIngredientResponse, RecipeWithIngredients } from '@/lib/types'

export const runtime = 'nodejs'

const apiKey = process.env.GOOGLE_GEMINI_API_KEY
const geminiModel = process.env.GEMINI_MODEL ?? 'gemini-1.5-flash-latest'

function buildCandidateSet(payload: GeminiIngredientResponse) {
  const candidates = new Set<string>()
  const push = (value?: string) => {
    if (!value) return
    const normalized = value.trim().toLowerCase()
    if (normalized) {
      candidates.add(normalized)
    }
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
  const matched = ingredients.find((item) => {
    const normalizedName = item.name.trim().toLowerCase()
    if (candidates.has(normalizedName)) return true
    return item.aliases.some((alias) => candidates.has(alias.trim().toLowerCase()))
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
        ? `ユーザーの位置情報（緯度:${latitude}, 経度:${longitude}）もヒントにしてください。`
        : '位置情報は提供されていません。'

    const prompt = `あなたはマレーシア/東南アジアの食材に詳しいフードガイドです。以下の条件で、画像に写った主要な食材を1つ特定してください。
${hints ? `ユーザーからのヒント: ${hints}` : 'ユーザーからの追加ヒントはありません。'}
${locationHint}

必ず以下のJSONだけで回答してください:
{
  "ingredientName": "食材の一般的な英語名（小文字）",
  "ingredientNameJa": "日本語での名称",
  "confidence": 0.0-1.0,
  "alternatives": ["別名1", "別名2"],
  "description": "食材の特徴を日本語で30文字程度"
}

条件:
- 食材が複数写っていても最も主要な1つのみ。
- 英語名と別名には lady's finger / kangkung のような地域名も含める。
- JSON以外の出力は禁止。`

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

    const candidates = buildCandidateSet(ingredientData)
    const { ingredient, recipes } = await findIngredientAndRecipes(candidates)

    return NextResponse.json({
      ingredientName: ingredient?.name ?? ingredientData.ingredientName,
      ingredient,
      gemini: ingredientData,
      recipes,
    })
  } catch (error) {
    console.error('Gemini API error:', error)
    return NextResponse.json(
      { error: '食材の識別に失敗しました。もう一度お試しください。' },
      { status: 500 }
    )
  }
}
