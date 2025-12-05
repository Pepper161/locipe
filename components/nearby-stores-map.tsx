'use client'

import { useMemo } from 'react'
import {
  APIProvider,
  Map,
  Marker,
  AdvancedMarker,
  Pin,
} from '@vis.gl/react-google-maps'
import { useTranslations } from 'next-intl'
import type { NearbyStore } from '@/lib/types'

type StoreWithLocation = NearbyStore & {
  location: {
    latitude: number
    longitude: number
  }
}

const USER_ICON_DATA_URL =
  'data:image/svg+xml;charset=UTF-8,' +
  encodeURIComponent(
    `<svg width="28" height="28" viewBox="0 0 28 28" xmlns="http://www.w3.org/2000/svg">
      <circle cx="14" cy="14" r="8" fill="#1A73E8" stroke="#FFFFFF" stroke-width="4" />
    </svg>`
  )

interface NearbyStoresMapProps {
  apiKey: string
  stores: NearbyStore[]
  userLocation?: { latitude: number; longitude: number } | null
}

function toStoreWithLocation(
  store: NearbyStore
): store is StoreWithLocation {
  return Boolean(store.location)
}

export function NearbyStoresMap({
  apiKey,
  stores,
  userLocation,
}: NearbyStoresMapProps) {
  const t = useTranslations('nearbyStores')
  const storesWithLocation = useMemo(
    () => stores.filter(toStoreWithLocation),
    [stores]
  )

  const mapCenter = useMemo(() => {
    if (userLocation) {
      return {
        lat: userLocation.latitude,
        lng: userLocation.longitude,
      }
    }

    if (storesWithLocation.length === 0) {
      return null
    }

    const { latitude, longitude } = storesWithLocation.reduce(
      (acc, store) => {
        acc.latitude += store.location.latitude
        acc.longitude += store.location.longitude
        return acc
      },
      { latitude: 0, longitude: 0 }
    )

    return {
      lat: latitude / storesWithLocation.length,
      lng: longitude / storesWithLocation.length,
    }
  }, [storesWithLocation, userLocation])

  if (!apiKey || !mapCenter) {
    return null
  }

  const mapId = process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID
  const hasMapId = Boolean(mapId)

  return (
    <APIProvider apiKey={apiKey}>
      <div
        className="h-64 w-full overflow-hidden rounded-xl border"
        style={{ borderColor: '#F0F0F0' }}
      >
        <Map
          mapId={hasMapId ? mapId : undefined}
          defaultCenter={mapCenter}
          defaultZoom={13}
          gestureHandling="greedy"
          disableDefaultUI
          zoomControl
          fullscreenControl={false}
          streetViewControl={false}
        >
          {userLocation &&
            (hasMapId ? (
              <AdvancedMarker
                position={{
                  lat: userLocation.latitude,
                  lng: userLocation.longitude,
                }}
                title={t('currentLocation')}
              >
                <Pin
                  background="#1A73E8"
                  borderColor="#FFFFFF"
                  glyphColor="#FFFFFF"
                />
              </AdvancedMarker>
            ) : (
              <Marker
                position={{
                  lat: userLocation.latitude,
                  lng: userLocation.longitude,
                }}
                title={t('currentLocation')}
                icon={USER_ICON_DATA_URL}
              />
            ))}

          {storesWithLocation.map((store) => (
            <Marker
              key={store.placeId ?? store.name}
              position={{
                lat: store.location.latitude,
                lng: store.location.longitude,
              }}
              title={store.name}
            />
          ))}
        </Map>
      </div>
    </APIProvider>
  )
}
