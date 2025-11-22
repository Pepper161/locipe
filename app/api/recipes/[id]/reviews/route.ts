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

    const reviews = await getReviewClient(prisma).findMany({
      where: { recipeId },
      orderBy: { createdAt: 'desc' },
    })

    return NextResponse.json({ reviews })
  } catch (error) {
    console.error('Reviews fetch error:', error)
    return NextResponse.json(
      { error: 'レビューの取得に失敗しました' },
      { status: 500 }
    )
  }
}

export async function POST(
  request: NextRequest,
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

    const payload = await request.json().catch(() => ({}))
    const rawAuthor = typeof payload.author === 'string' ? payload.author : ''
    const rawBody = typeof payload.body === 'string' ? payload.body : ''
    const ratingValue = Number(payload.rating)

    const author = rawAuthor.trim() || '名無し'
    const body = rawBody.trim()

    if (!body) {
      return NextResponse.json(
        { error: 'コメントを入力してください' },
        { status: 400 }
      )
    }

    if (body.length > 500) {
      return NextResponse.json(
        { error: 'コメントは500文字以内で入力してください' },
        { status: 400 }
      )
    }

    const rating =
      Number.isFinite(ratingValue) && ratingValue >= 1 && ratingValue <= 5
        ? Math.round(ratingValue)
        : null

    // レシピ存在チェック
    const recipe = await prisma.recipe.findUnique({
      where: { id: recipeId },
      select: { id: true },
    })
    if (!recipe) {
      return NextResponse.json(
        { error: 'レシピが見つかりませんでした' },
        { status: 404 }
      )
    }

    const created = await getReviewClient(prisma).create({
      data: {
        recipeId,
        author,
        body,
        rating,
      },
    })

    return NextResponse.json({ review: created }, { status: 201 })
  } catch (error) {
    console.error('Review post error:', error)
    return NextResponse.json(
      { error: 'レビューの投稿に失敗しました' },
      { status: 500 }
    )
  }
}
type ReviewRecord = {
  id: number
  recipeId: number
  author: string
  body: string
  rating: number | null
  createdAt: Date
  updatedAt: Date
}

type ReviewDelegate = {
  findMany: (args: {
    where: { recipeId: number }
    orderBy: { createdAt: 'desc' }
  }) => Promise<ReviewRecord[]>
  create: (args: {
    data: {
      recipeId: number
      author: string
      body: string
      rating: number | null
    }
  }) => Promise<ReviewRecord>
}

function getReviewClient(client: typeof prisma): ReviewDelegate {
  return (client as unknown as { review: ReviewDelegate }).review
}
