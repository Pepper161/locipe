import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const ingredientName = searchParams.get('ingredient')

    if (!ingredientName) {
      return NextResponse.json(
        { error: '食材名が指定されていません' },
        { status: 400 }
      )
    }

    // 食材名（複数の呼び名）で検索
    const ingredients = await prisma.ingredient.findMany({
      where: {
        names: {
          hasSome: [ingredientName.toLowerCase()],
        },
      },
      include: {
        recipes: {
          include: {
            recipe: {
              include: {
                ingredients: {
                  include: {
                    ingredient: true,
                  },
                },
                steps: {
                  orderBy: {
                    stepNumber: 'asc',
                  },
                },
              },
            },
          },
          take: 4, // 最大4つのレシピを返す
        },
      },
    })

    if (ingredients.length === 0) {
      return NextResponse.json({
        recipes: [],
        message: 'この食材を使ったレシピが見つかりませんでした',
      })
    }

    // レシピを抽出
    const recipes = ingredients
      .flatMap((ing) => ing.recipes.map((r) => r.recipe))
      .slice(0, 4)

    return NextResponse.json({ recipes })
  } catch (error) {
    console.error('Recipe search error:', error)
    return NextResponse.json(
      { error: 'レシピの検索に失敗しました' },
      { status: 500 }
    )
  }
}
