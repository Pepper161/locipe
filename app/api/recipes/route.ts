import { NextRequest, NextResponse } from 'next/server'

import { getRecipeResultsPage } from '@/lib/recipe-results'
import { resolveRequestLocale } from '@/lib/request-locale'

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const generationRequestIdRaw = searchParams.get('generationRequestId')?.trim()
    const ingredientIdRaw = searchParams.get('ingredientId')?.trim()
    const limitRaw = searchParams.get('limit')?.trim()
    const cursorRaw = searchParams.get('cursor')?.trim()

    if (!generationRequestIdRaw) {
      return NextResponse.json(
        { error: 'generationRequestId is required' },
        { status: 400 }
      )
    }

    const generationRequestId = Number(generationRequestIdRaw)
    if (!Number.isFinite(generationRequestId)) {
      return NextResponse.json(
        { error: 'generationRequestId must be a number' },
        { status: 400 }
      )
    }

    const ingredientId = ingredientIdRaw ? Number(ingredientIdRaw) : null
    const locale = await resolveRequestLocale(request)

    const payload = await getRecipeResultsPage({
      generationRequestId,
      ingredientId,
      limit: limitRaw ? Number(limitRaw) : undefined,
      cursor: cursorRaw,
      locale: locale === 'ja' ? 'ja' : 'en',
    })

    return NextResponse.json(payload)
  } catch (error) {
    console.error('Recipe fetch error:', error)
    return NextResponse.json(
      { error: 'レシピの取得に失敗しました' },
      { status: 500 }
    )
  }
}
