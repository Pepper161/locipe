import { NextRequest, NextResponse } from 'next/server'

import { findRecipesByIngredientId } from '@/lib/ingredients'
import { resolveRequestLocale } from '@/lib/request-locale'

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const ingredientIdRaw = searchParams.get('ingredientId')?.trim()

    if (!ingredientIdRaw) {
      return NextResponse.json(
        { error: 'ingredientId is required' },
        { status: 400 }
      )
    }

    const ingredientId = Number(ingredientIdRaw)
    if (!Number.isFinite(ingredientId)) {
      return NextResponse.json(
        { error: 'ingredientId must be a number' },
        { status: 400 }
      )
    }

    const locale = await resolveRequestLocale(request)
    const { recipes } = await findRecipesByIngredientId(ingredientId, 4, locale)

    return NextResponse.json({ recipes })
  } catch (error) {
    console.error('Recipe fetch error:', error)
    return NextResponse.json(
      { error: 'レシピの取得に失敗しました' },
      { status: 500 }
    )
  }
}
