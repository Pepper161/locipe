import { NextRequest, NextResponse } from 'next/server'

import { findRecipesByIngredientTerms } from '@/lib/ingredients'
import { resolveRequestLocale } from '@/lib/request-locale'
import type { GeminiIngredientResponse } from '@/lib/types'

type IngredientMatchRequest = {
  gemini?: GeminiIngredientResponse & {
    ingredientNameJa?: string
  }
  ingredientName?: string
  manualInput?: string
  alternatives?: string[]
  ingredient?: {
    name?: string
    aliases?: string[]
  }
}

function collectCandidateNames(payload: IngredientMatchRequest): string[] {
  const names = new Set<string>()

  const pushName = (value?: unknown) => {
    if (typeof value !== 'string') {
      return
    }
    const trimmed = value.trim()
    if (trimmed) {
      names.add(trimmed)
    }
  }

  const pushMany = (values?: unknown) => {
    if (!Array.isArray(values)) {
      return
    }
    values.forEach((value) => pushName(value))
  }

  pushName(payload.ingredientName)
  pushName(payload.manualInput)
  pushName(payload.ingredient?.name)
  pushName(payload.gemini?.ingredientName)
  pushName(payload.gemini?.ingredientNameJa)

  pushMany(payload.alternatives)
  pushMany(payload.ingredient?.aliases)
  pushMany(payload.gemini?.alternatives)

  return Array.from(names)
}

export async function POST(request: NextRequest) {
  try {
    const payload = (await request.json()) as IngredientMatchRequest
    const candidateNames = collectCandidateNames(payload)

    if (candidateNames.length === 0) {
      return NextResponse.json(
        { error: 'Geminiの識別結果が見つかりませんでした' },
        { status: 400 }
      )
    }

    const locale = await resolveRequestLocale(request)
    const { ingredients, recipes } = await findRecipesByIngredientTerms(
      candidateNames,
      4,
      locale
    )

    return NextResponse.json({
      candidates: candidateNames,
      ingredient: ingredients[0] ?? null,
      recipes,
      hitCount: recipes.length,
      message:
        recipes.length === 0
          ? '一致するレシピが見つかりませんでした'
          : undefined,
    })
  } catch (error) {
    console.error('Ingredient lookup error:', error)
    return NextResponse.json(
      { error: 'レシピ候補の取得に失敗しました' },
      { status: 500 }
    )
  }
}
