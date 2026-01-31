import { NextRequest, NextResponse, after } from 'next/server'
import { randomUUID } from 'crypto'
import { prisma } from '@/lib/prisma'

export const runtime = 'nodejs'

const MIN_INTERVAL_MS = 10 * 1000
const DAILY_LIMIT = 5

type ApiErrorCode = 'BAD_REQUEST' | 'INTERNAL'

function buildErrorPayload(
  code: ApiErrorCode,
  message: string,
  details?: Record<string, unknown>
) {
  const requestId = randomUUID()
  console.error('[recipes-generate] error', {
    requestId,
    code,
    message,
    details,
  })
  return {
    ok: false,
    error: {
      code,
      message,
      details,
      requestId,
    },
  }
}

export async function POST(request: NextRequest) {
  try {
    const payload = (await request.json()) as {
      ingredientName?: string | null
      hints?: string | null
      excludeRecipeIds?: number[]
      allowOverLimit?: boolean
    }

    const ingredientName = payload?.ingredientName?.trim()
    if (!ingredientName) {
      const errorPayload = buildErrorPayload(
        'BAD_REQUEST',
        '食材名が不正です。'
      )
      return NextResponse.json(errorPayload, { status: 400 })
    }

    const now = Date.now()
    const lastAtRaw = request.cookies.get('__gen_last')?.value
    const lastAt = lastAtRaw ? Number(lastAtRaw) : null
    if (Number.isFinite(lastAt) && now - Number(lastAt) < MIN_INTERVAL_MS) {
      const errorPayload = buildErrorPayload(
        'BAD_REQUEST',
        '連続での生成はできません。少し待ってから再試行してください。'
      )
      return NextResponse.json(errorPayload, { status: 429 })
    }

    const today = new Date().toISOString().slice(0, 10)
    const dailyRaw = request.cookies.get('__gen_daily')?.value ?? ''
    const [storedDate, storedCountRaw] = dailyRaw.split(':')
    const storedCount = Number(storedCountRaw)
    const dailyCount =
      storedDate === today && Number.isFinite(storedCount) ? storedCount : 0
    if (dailyCount >= DAILY_LIMIT) {
      const errorPayload = buildErrorPayload(
        'BAD_REQUEST',
        '本日の生成上限に達しました。'
      )
      return NextResponse.json(errorPayload, { status: 429 })
    }

    const excludeRecipeIds = Array.isArray(payload?.excludeRecipeIds)
      ? payload.excludeRecipeIds.filter((id) => Number.isFinite(id))
      : []

    after(async () => {
      try {
        const ingredient = await prisma.ingredient.findFirst({
          where: {
            OR: [
              { name: { equals: ingredientName, mode: 'insensitive' } },
              { aliases: { has: ingredientName } },
            ],
          },
        })

        if (!ingredient) {
          return
        }

        const existingCount = await prisma.recipe.count({
          where: { recipeIngredients: { some: { ingredientId: ingredient.id } } },
        })

        if (existingCount >= 4 && !payload?.allowOverLimit) {
          return
        }

        const title = `${ingredientName} recipe`
        const description = `${ingredientName} を使った簡単レシピです。`
        const instructions = [
          `1. ${ingredientName} を下ごしらえする。`,
          '2. フライパンで軽く炒める。',
          '3. 味を整えて完成。',
        ].join('\n')

        const recipe = await prisma.recipe.create({
          data: {
            name: title,
            description,
            instructions,
            recipeIngredients: {
              create: {
                ingredientId: ingredient.id,
                amount: null,
                unit: null,
                note: null,
              },
            },
          },
        })

        if (excludeRecipeIds.includes(recipe.id)) {
          return
        }
      } catch (error) {
        console.error('[recipes-generate] background failed', error)
      }
    })

    const response = NextResponse.json({ ok: true, queued: true }, { status: 202 })
    response.cookies.set('__gen_last', String(now), {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
    })
    response.cookies.set('__gen_daily', `${today}:${dailyCount + 1}`, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
    })
    return response
  } catch (error) {
    console.error('Generate recipe failed', error)
    const errorPayload = buildErrorPayload(
      'INTERNAL',
      'レシピ生成に失敗しました。'
    )
    return NextResponse.json(errorPayload, { status: 500 })
  }
}
