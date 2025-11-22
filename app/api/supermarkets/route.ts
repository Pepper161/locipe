import { NextResponse } from 'next/server'

type PlacesResponse = {
  results?: Array<{
    place_id: string
    name: string
    vicinity?: string
    formatted_address?: string
    rating?: number
    user_ratings_total?: number
    opening_hours?: {
      open_now?: boolean
    }
  }>
  status?: string
  error_message?: string
}

const DEFAULT_RADIUS_METERS = 4000

export async function POST(request: Request) {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY

  if (!apiKey) {
    return NextResponse.json(
      { error: 'Google Maps APIキーが設定されていません' },
      { status: 500 }
    )
  }

  try {
    const { latitude, longitude } = await request.json()

    if (
      typeof latitude !== 'number' ||
      typeof longitude !== 'number' ||
      Number.isNaN(latitude) ||
      Number.isNaN(longitude)
    ) {
      return NextResponse.json(
        { error: '緯度・経度が正しく指定されていません' },
        { status: 400 }
      )
    }

    const url = new URL('https://maps.googleapis.com/maps/api/place/nearbysearch/json')
    url.searchParams.set('location', `${latitude},${longitude}`)
    url.searchParams.set('radius', String(DEFAULT_RADIUS_METERS))
    url.searchParams.set('type', 'supermarket')
    url.searchParams.set('language', 'ja')
    url.searchParams.set('key', apiKey)

    const response = await fetch(url, {
      // 位置情報はユーザーごとに異なるためキャッシュしない
      cache: 'no-store',
    })

    if (!response.ok) {
      return NextResponse.json(
        { error: 'Google Maps APIの呼び出しに失敗しました' },
        { status: 502 }
      )
    }

    const data = (await response.json()) as PlacesResponse

    if (data.error_message) {
      console.error('[supermarkets] Google Maps API error:', data.error_message)
      return NextResponse.json(
        { error: 'Google Maps APIからエラーが返されました' },
        { status: 502 }
      )
    }

    const results = (data.results ?? []).slice(0, 5).map((place) => ({
      placeId: place.place_id,
      name: place.name,
      address: place.vicinity ?? place.formatted_address ?? null,
      rating: typeof place.rating === 'number' ? place.rating : null,
      userRatingsTotal:
        typeof place.user_ratings_total === 'number' ? place.user_ratings_total : null,
      openNow:
        typeof place.opening_hours?.open_now === 'boolean'
          ? place.opening_hours?.open_now
          : null,
      mapUrl: place.place_id
        ? `https://www.google.com/maps/place/?q=place_id:${place.place_id}`
        : undefined,
    }))

    return NextResponse.json({ results })
  } catch (error) {
    console.error('[supermarkets] unexpected error', error)
    return NextResponse.json(
      { error: '周辺のスーパー情報の取得中にエラーが発生しました' },
      { status: 500 }
    )
  }
}
