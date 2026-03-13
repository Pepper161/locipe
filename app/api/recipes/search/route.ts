import { NextRequest, NextResponse } from 'next/server'

import { findRecipesByIngredientTerms } from '@/lib/ingredients'
import { resolveRequestLocale } from '@/lib/request-locale'

const DEFAULT_SEARCH_LIMIT = 12
const MAX_SEARCH_LIMIT = 48

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const ingredientName = searchParams.get('ingredient')?.trim()
    const limitRaw = searchParams.get('limit')?.trim()

    if (!ingredientName) {
      return NextResponse.json(
        { error: '食材名が指定されていません' },
        { status: 400 }
      )
    }

    const locale = await resolveRequestLocale(request)
    const parsedLimit = Number(limitRaw ?? DEFAULT_SEARCH_LIMIT)
    const limit = Math.min(
      Math.max(
        Number.isFinite(parsedLimit) ? Math.trunc(parsedLimit) : DEFAULT_SEARCH_LIMIT,
        DEFAULT_SEARCH_LIMIT
      ),
      MAX_SEARCH_LIMIT
    )
    const { recipes, totalCount } = await findRecipesByIngredientTerms(
      [ingredientName],
      limit,
      locale
    )

    if (recipes.length === 0) {
      return NextResponse.json({
        recipes: [],
        message: 'この食材を使ったレシピが見つかりませんでした',
      })
    }

    return NextResponse.json({
      recipes,
      currentCount: recipes.length,
      limit,
      totalCount,
      hasMore: totalCount > recipes.length,
    })
  } catch (error) {
    console.error('Recipe search error:', error)
    return NextResponse.json(
      { error: 'レシピの検索に失敗しました' },
      { status: 500 }
    )
  }
}
