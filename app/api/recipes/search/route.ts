import { NextRequest, NextResponse } from 'next/server'

import { findRecipesByIngredientTerms } from '@/lib/ingredients'
import { resolveRequestLocale } from '@/lib/request-locale'

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const ingredientName = searchParams.get('ingredient')?.trim()

    if (!ingredientName) {
      return NextResponse.json(
        { error: '食材名が指定されていません' },
        { status: 400 }
      )
    }

    const locale = await resolveRequestLocale(request)
    const { recipes } = await findRecipesByIngredientTerms(
      [ingredientName],
      4,
      locale
    )

    if (recipes.length === 0) {
      return NextResponse.json({
        recipes: [],
        message: 'この食材を使ったレシピが見つかりませんでした',
      })
    }

    return NextResponse.json({ recipes })
  } catch (error) {
    console.error('Recipe search error:', error)
    return NextResponse.json(
      { error: 'レシピの検索に失敗しました' },
      { status: 500 }
    )
  }
}
