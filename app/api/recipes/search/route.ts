import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import type { RecipeWithIngredients } from '@/lib/types'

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

    const lowerCased = ingredientName.toLowerCase()

    const ingredients = await prisma.ingredient.findMany({
      where: {
        OR: [
          { name: { equals: ingredientName, mode: 'insensitive' } },
          { aliases: { hasSome: [ingredientName, lowerCased] } },
        ],
      },
      include: {
        recipeIngredients: {
          include: {
            recipe: {
              include: {
                recipeIngredients: {
                  include: {
                    ingredient: true,
                  },
                },
              },
            },
          },
        },
      },
    })

    if (ingredients.length === 0) {
      return NextResponse.json({
        recipes: [],
        message: 'この食材を使ったレシピが見つかりませんでした',
      })
    }

    const recipeMap = new Map<number, RecipeWithIngredients>()

    ingredients.forEach((ing) => {
      ing.recipeIngredients.forEach(({ recipe }) => {
        if (!recipeMap.has(recipe.id)) {
          recipeMap.set(recipe.id, recipe as RecipeWithIngredients)
        }
      })
    })

    const recipes = Array.from(recipeMap.values()).slice(0, 4)

    return NextResponse.json({ recipes })
  } catch (error) {
    console.error('Recipe search error:', error)
    return NextResponse.json(
      { error: 'レシピの検索に失敗しました' },
      { status: 500 }
    )
  }
}
