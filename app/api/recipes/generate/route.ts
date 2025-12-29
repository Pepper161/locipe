import { NextRequest, NextResponse } from 'next/server'
import { generateDraftRecipe } from '@/lib/ai/generateDraftRecipe'

export const runtime = 'nodejs'

const apiKey = process.env.GOOGLE_GEMINI_API_KEY
const geminiModel = process.env.GEMINI_MODEL ?? 'gemini-2.5-flash'

export async function POST(request: NextRequest) {
  try {
    if (!apiKey) {
      return NextResponse.json(
        { error: 'Gemini API?????????????' },
        { status: 500 }
      )
    }

    const payload = (await request.json()) as {
      ingredientName?: string | null
      hints?: string | null
    }

    const ingredientName = payload?.ingredientName?.trim()
    if (!ingredientName) {
      return NextResponse.json(
        { error: '?????????????' },
        { status: 400 }
      )
    }

    const draft = await generateDraftRecipe({
      ingredientName,
      hints: payload?.hints ?? null,
      locationHint: 'No location data provided.',
      apiKey,
      model: geminiModel,
      skipCache: true,
    })

    if (!draft) {
      return NextResponse.json(
        { error: '?????????????' },
        { status: 502 }
      )
    }

    return NextResponse.json({ ok: true, recipeId: draft.id })
  } catch (error) {
    console.error('Generate recipe failed', error)
    return NextResponse.json(
      { error: '?????????????' },
      { status: 500 }
    )
  }
}