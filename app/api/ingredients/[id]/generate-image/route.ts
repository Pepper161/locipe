import { NextResponse } from 'next/server'

export async function POST() {
  return NextResponse.json(
    { error: 'not_implemented', message: 'Ingredient image generation is unavailable.' },
    { status: 501 }
  )
}

export async function GET() {
  return NextResponse.json(
    { error: 'not_implemented', message: 'Ingredient image generation is unavailable.' },
    { status: 501 }
  )
}
