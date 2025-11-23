import { NextResponse } from 'next/server'

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const lat = searchParams.get('lat')
  const lng = searchParams.get('lng')

  if (!lat || !lng) {
    return NextResponse.json(
      { error: '緯度または経度が指定されていません' },
      { status: 400 }
    )
  }

  try {
    const nominatimUrl = new URL('https://nominatim.openstreetmap.org/reverse')
    nominatimUrl.searchParams.set('format', 'jsonv2')
    nominatimUrl.searchParams.set('lat', lat)
    nominatimUrl.searchParams.set('lon', lng)
    nominatimUrl.searchParams.set('zoom', '14')
    nominatimUrl.searchParams.set('addressdetails', '1')

    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 5000)

    const response = await fetch(nominatimUrl, {
      headers: {
        'User-Agent': 'Locipe/1.0 (location lookup)',
      },
      signal: controller.signal,
      next: {
        revalidate: 300,
      },
    })

    clearTimeout(timeoutId)

    if (!response.ok) {
      return NextResponse.json(
        { error: '外部の地名サービスが利用できませんでした' },
        { status: 502 }
      )
    }

    const data = await response.json()
    const address = data?.address ?? {}
    const displayName =
      address.neighbourhood ||
      address.suburb ||
      address.city_district ||
      address.town ||
      address.village ||
      address.city ||
      address.state ||
      address.county ||
      data?.display_name ||
      ''

    return NextResponse.json({
      displayName,
    })
  } catch (error) {
    console.error('[reverse-geocode] error', error)

    // タイムアウトやネットワークエラーの場合は、デフォルト値を返す
    if (error instanceof Error && (error.name === 'AbortError' || error.message.includes('fetch failed'))) {
      return NextResponse.json({
        displayName: '現在地',
      })
    }

    return NextResponse.json(
      { error: '地名の取得中にエラーが発生しました' },
      { status: 500 }
    )
  }
}
