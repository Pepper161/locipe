import { NextRequest, NextResponse } from 'next/server'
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
  _request: NextRequest,
  { params }: { params: RouteParams | Promise<RouteParams> }
) {
  try {
    const resolved = await resolveParams(params)
    const recipeId = Number(resolved.id)
    if (Number.isNaN(recipeId)) {
      return NextResponse.json(
        { error: 'レシピIDが不正です' },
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
                aliases: true,
                imageUrl: true,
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
      return NextResponse.json(
        { error: 'レシピが見つかりませんでした' },
        { status: 404 }
      )
    }

    return NextResponse.json({ recipe })
  } catch (error) {
    console.error('Recipe fetch error:', error)
    return NextResponse.json(
      { error: 'レシピの取得に失敗しました' },
      { status: 500 }
    )
  }
}
