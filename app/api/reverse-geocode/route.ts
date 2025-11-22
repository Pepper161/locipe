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

    const response = await fetch(nominatimUrl, {
      headers: {
        'User-Agent': 'Locipe/1.0 (location lookup)',
      },
      next: {
        revalidate: 300,
      },
    })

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
    return NextResponse.json(
      { error: '地名の取得中にエラーが発生しました' },
      { status: 500 }
    )
  }
}
