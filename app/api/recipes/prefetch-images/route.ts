import { NextResponse } from 'next/server'

export async function POST() {
  return NextResponse.json(
    { error: 'not_implemented', message: 'Recipe image prefetch is unavailable.' },
    { status: 501 }
  )
}

export async function GET() {
  return NextResponse.json(
    { error: 'not_implemented', message: 'Recipe image prefetch is unavailable.' },
    { status: 501 }
  )
}
