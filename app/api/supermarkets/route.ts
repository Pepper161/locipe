import { NextResponse } from 'next/server'
import type { NearbyStore } from '@/lib/types'
import { ensureLocale } from '@/lib/request-locale'

type PlacesResponse = {
  places?: Array<{
    id?: string
    displayName?: {
      text?: string
    }
    formattedAddress?: string
    rating?: number
    userRatingCount?: number
    currentOpeningHours?: {
      openNow?: boolean
    }
    googleMapsUri?: string
    location?: {
      latitude?: number
      longitude?: number
    }
  }>
  error?: {
    message?: string
  }
}

const DEFAULT_RADIUS_METERS = 4000
const PLACES_FIELD_MASK =
  'places.id,places.displayName,places.formattedAddress,places.rating,places.userRatingCount,places.currentOpeningHours.openNow,places.googleMapsUri,places.location'
const PLACES_TEXT_SEARCH_URL = 'https://places.googleapis.com/v1/places:searchText'

export async function POST(request: Request) {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY

  if (!apiKey) {
    return NextResponse.json(
      { error: 'Google Maps APIキーが設定されていません' },
      { status: 500 }
    )
  }

  try {
    const { latitude, longitude, locale } = await request.json()
    const resolvedLocale = ensureLocale(locale)
    const languageCode = resolvedLocale === 'ja' ? 'ja' : 'en'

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

    const response = await fetch(PLACES_TEXT_SEARCH_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': PLACES_FIELD_MASK,
      },
      body: JSON.stringify({
        textQuery: 'mart',
        languageCode,
        pageSize: 5,
        locationBias: {
          circle: {
            center: {
              latitude,
              longitude,
            },
            radius: DEFAULT_RADIUS_METERS,
          },
        },
      }),
      cache: 'no-store',
    })

    const data = (await response.json()) as PlacesResponse

    if (!response.ok) {
      console.error('[supermarkets] Google Maps API error:', data?.error?.message)
      return NextResponse.json(
        { error: data?.error?.message ?? 'Google Maps APIの呼び出しに失敗しました' },
        { status: 502 }
      )
    }

    const results: NearbyStore[] = (data.places ?? []).map((place) => ({
      placeId: place.id ?? null,
      name: place.displayName?.text ?? '名称不明の店舗',
      address: place.formattedAddress ?? null,
      rating: typeof place.rating === 'number' ? place.rating : null,
      userRatingsTotal:
        typeof place.userRatingCount === 'number' ? place.userRatingCount : null,
      openNow:
        typeof place.currentOpeningHours?.openNow === 'boolean'
          ? place.currentOpeningHours.openNow
          : null,
      mapUrl: place.googleMapsUri ?? null,
      location:
        typeof place.location?.latitude === 'number' &&
        typeof place.location?.longitude === 'number'
          ? {
              latitude: place.location.latitude,
              longitude: place.location.longitude,
            }
          : null,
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
