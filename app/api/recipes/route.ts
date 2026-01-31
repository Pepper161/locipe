import { NextRequest, NextResponse } from 'next/server'

import { prisma } from '@/lib/prisma'
import { resolveRequestLocale } from '@/lib/request-locale'
import { localizeRecipes } from '@/lib/recipes'

type Cursor = {
  createdAt: string
  id: number
}

function decodeCursor(value?: string | null): Cursor | null {
  if (!value) return null
  try {
    const parsed = JSON.parse(Buffer.from(value, 'base64').toString('utf8')) as Cursor
    if (!parsed?.createdAt || !Number.isFinite(parsed?.id)) {
      return null
    }
    return parsed
  } catch {
    return null
  }
}

function encodeCursor(cursor: Cursor) {
  return Buffer.from(JSON.stringify(cursor)).toString('base64')
}

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const ingredientIdRaw = searchParams.get('ingredientId')?.trim()
    const limitRaw = searchParams.get('limit')?.trim()
    const cursorRaw = searchParams.get('cursor')?.trim()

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

    const limit = Math.min(Math.max(Number(limitRaw ?? 20), 1), 20)
    const cursor = decodeCursor(cursorRaw)
    const locale = await resolveRequestLocale(request)

    const whereCursor = cursor
      ? {
          OR: [
            { createdAt: { lt: new Date(cursor.createdAt) } },
            {
              createdAt: new Date(cursor.createdAt),
              id: { lt: cursor.id },
            },
          ],
        }
      : undefined

    const recipes = await prisma.recipe.findMany({
      where: {
        AND: [
          { recipeIngredients: { some: { ingredientId } } },
          ...(whereCursor ? [whereCursor] : []),
        ],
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
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    })

    const sliced = recipes.slice(0, limit)
    const localized = localizeRecipes(sliced, locale)
    const next = recipes.length > limit ? recipes[limit] : null
    const nextCursor = next
      ? encodeCursor({ createdAt: next.createdAt.toISOString(), id: next.id })
      : null

    const count = await prisma.recipe.count({
      where: { recipeIngredients: { some: { ingredientId } } },
    })

    const targetCount = 4
    const isGenerating = count < targetCount

    return NextResponse.json({
      recipes: localized,
      nextCursor,
      currentCount: count,
      targetCount,
      isGenerating,
    })
  } catch (error) {
    console.error('Recipe fetch error:', error)
    return NextResponse.json(
      { error: 'レシピの取得に失敗しました' },
      { status: 500 }
    )
  }
}
