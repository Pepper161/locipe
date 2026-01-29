import { NextRequest, NextResponse } from 'next/server'
import { randomUUID } from 'crypto'
import { localizeRecipe } from '@/lib/recipes'
import { resolveRequestLocale } from '@/lib/request-locale'
import { prisma } from '@/lib/prisma'

type RouteParams = { id: string }

async function resolveParams(
  params: RouteParams | Promise<RouteParams>
): Promise<RouteParams> {
  if (
    params &&
    typeof params === 'object' &&
    'then' in params &&
    typeof (params as Promise<RouteParams>).then === 'function'
  ) {
    return await (params as Promise<RouteParams>)
  }
  return params as RouteParams
}

export async function GET(
  request: NextRequest,
  { params }: { params: RouteParams | Promise<RouteParams> }
) {
  try {
    const resolved = await resolveParams(params)
    const recipeId = Number(resolved.id)
    if (Number.isNaN(recipeId)) {
      const requestId = randomUUID()
      console.error('[recipe-detail] error', {
        requestId,
        code: 'BAD_REQUEST',
        message: 'レシピIDが不正です',
      })
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'BAD_REQUEST',
            message: 'レシピIDが不正です',
            requestId,
          },
        },
        { status: 400 }
      )
    }

    const recipe = await prisma.recipe.findUnique({
      where: { id: recipeId },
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
          orderBy: {
            ingredient: {
              name: 'asc',
            },
          },
        },
      },
    })

    if (!recipe) {
      const requestId = randomUUID()
      console.error('[recipe-detail] error', {
        requestId,
        code: 'NOT_FOUND',
        message: 'レシピが見つかりませんでした',
        recipeId,
      })
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'NOT_FOUND',
            message: 'レシピが見つかりませんでした',
            requestId,
          },
        },
        { status: 404 }
      )
    }

    const locale = await resolveRequestLocale(request)
    const localized = localizeRecipe(recipe, locale)

    return NextResponse.json({ ok: true, recipe: localized })
  } catch (error) {
    const requestId = randomUUID()
    console.error('Recipe fetch error:', error, { requestId })
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: 'INTERNAL',
          message: 'レシピの取得に失敗しました',
          requestId,
        },
      },
      { status: 500 }
    )
  }
}
