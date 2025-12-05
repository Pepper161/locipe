'use client'

import { useState } from 'react'
import Image from 'next/image'
import { MapPin } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { useRouter } from '@/i18n/navigation'
import toast, { Toaster } from 'react-hot-toast'
import { ImageUpload } from '@/components/image-upload'
import { Button } from '@/components/ui/button'
import { ClientErrorNotice } from '@/components/client-error-notice'
import { LanguageSwitcher } from '@/components/language-switcher'

export default function Home() {
  const router = useRouter()
  const locale = useLocale()
  const tHome = useTranslations('home')
  const [isLoading, setIsLoading] = useState(false)
  const [isLocating, setIsLocating] = useState(false)
  const [location, setLocation] = useState<{ latitude: number; longitude: number } | null>(null)
  const [locationLabel, setLocationLabel] = useState<string | null>(null)
  const [isResolvingLocationLabel, setIsResolvingLocationLabel] = useState(false)

  const handleImageSelect = async (file: File, hints?: string) => {
    setIsLoading(true)

    try {
      const formData = new FormData()
      formData.append('image', file)
      if (hints) {
        formData.append('hints', hints)
      }
      if (location) {
        formData.append('latitude', String(location.latitude))
        formData.append('longitude', String(location.longitude))
      }

      const response = await fetch(
        `/api/identify-ingredient?locale=${encodeURIComponent(locale)}`,
        {
          method: 'POST',
          body: formData,
        }
      )

      if (!response.ok) {
        throw new Error(tHome('toasts.identifyFailed'))
      }

      const data = await response.json()

      const matchedIngredient =
        data?.ingredient?.name ??
        data?.ingredientName ??
        data?.gemini?.ingredientName ??
        data?.gemini?.alternatives?.[0]

      if (!matchedIngredient) {
        toast.error(tHome('toasts.missingResult'))
        return
      }

      const displayName =
        data?.ingredient?.name ??
        data?.gemini?.ingredientNameJa ??
        matchedIngredient
      const geminiDescription = data?.gemini?.description
      const geminiConfidence =
        typeof data?.gemini?.confidence === 'number'
          ? data.gemini.confidence
          : undefined
      const geminiJaName = data?.gemini?.ingredientNameJa

      toast.success(tHome('toasts.identified', { name: displayName }))

      const recipes = data?.recipes ?? []
      if (recipes.length === 0) {
        toast.error(tHome('toasts.noRecipes'))
      }

      const searchParams = new URLSearchParams()
      if (matchedIngredient) {
        searchParams.set('ingredient', matchedIngredient)
      }
      if (geminiJaName) {
        searchParams.set('ingredientJa', geminiJaName)
      }
      if (geminiDescription) {
        searchParams.set('description', geminiDescription)
      }
      if (typeof geminiConfidence === 'number') {
        searchParams.set('confidence', geminiConfidence.toString())
      }
      if (hints) {
        searchParams.set('hints', hints)
      }

      const alternatives = data?.gemini?.alternatives ?? []
      const candidates = [matchedIngredient, ...alternatives].filter(Boolean)
      if (candidates.length > 0) {
        searchParams.set('candidates', candidates.join(','))
      }

      const targetPath = searchParams.toString()
        ? `/results?${searchParams.toString()}`
        : '/results'

      router.push(targetPath)
    } catch (error) {
      console.error('Error:', error)
      toast.error(tHome('toasts.genericError'))
    } finally {
      setIsLoading(false)
    }
  }

  const resolveLocationLabel = async (latitude: number, longitude: number) => {
    try {
      setIsResolvingLocationLabel(true)
      const params = new URLSearchParams({
        lat: String(latitude),
        lng: String(longitude),
      })
      const response = await fetch(`/api/reverse-geocode?${params.toString()}`)
      if (!response.ok) {
        throw new Error(tHome('toasts.reverseGeocodeFailed'))
      }
      const data = await response.json()
      setLocationLabel(data?.displayName ?? null)
    } catch (error) {
      console.error('reverse geocode error', error)
      setLocationLabel(null)
      toast.error(tHome('toasts.reverseGeocodeFailed'))
    } finally {
      setIsResolvingLocationLabel(false)
    }
  }

  const handleUseLocation = () => {
    if (!navigator.geolocation) {
      toast.error(tHome('toasts.locationUnsupported'))
      return
    }
    setIsLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocationLabel(null)
        setLocation({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        })
        resolveLocationLabel(pos.coords.latitude, pos.coords.longitude)
        toast.success(tHome('toasts.locationEnabled'))
        setIsLocating(false)
      },
      () => {
        toast.error(tHome('toasts.locationFailed'))
        setIsLocating(false)
      }
    )
  }

  return (
    <div className="min-h-screen" style={{ backgroundColor: '#FBF8F3' }}>
      <ClientErrorNotice />
      <Toaster position="top-center" />

      <header
        className="sticky top-0 z-10 backdrop-blur-sm"
        style={{ backgroundColor: '#FBF8F3E6' }}
      >
        <div className="container mx-auto flex items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <Image
              src="/logo-icon-only.png"
              alt="Locipe"
              width={36}
              height={36}
              className="rounded-lg"
            />
            <h1 className="text-2xl font-bold" style={{ color: '#E87722' }}>
              Locipe
            </h1>
          </div>
          <LanguageSwitcher />
        </div>
      </header>

      <main className="container mx-auto px-6 py-10">
        <div className="mx-auto max-w-2xl space-y-8">
          <div className="space-y-4 text-center">
            <h2 className="text-3xl font-bold md:text-4xl" style={{ color: '#2C2C2C' }}>
              {tHome.rich('heroTitle', {
                highlight: (chunks) => (
                  <span style={{ color: '#E87722' }}>{chunks}</span>
                ),
                br: () => <br />,
              })}
            </h2>
            <p className="text-base md:text-lg" style={{ color: '#666' }}>
              {tHome('heroSubtitle')}
            </p>
          </div>

          <ImageUpload onImageSelect={handleImageSelect} isLoading={isLoading} />

          <div className="space-y-2 text-center">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleUseLocation}
              disabled={isLocating}
              className="inline-flex items-center gap-2 text-sm"
              style={{ color: '#666' }}
            >
              <MapPin className="h-4 w-4" />
              {isLocating ? tHome('locationButtonLoading') : tHome('locationButtonIdle')}
            </Button>
            {location && (
              <div
                className="space-y-1 text-xs text-pretty"
                style={{ color: '#999' }}
              >
                <p>
                  {tHome('locationSummary', {
                    latitude: location.latitude.toFixed(4),
                    longitude: location.longitude.toFixed(4),
                  })}
                </p>
                {isResolvingLocationLabel && (
                  <p>{tHome('locationChecking')}</p>
                )}
                {!isResolvingLocationLabel && locationLabel && (
                  <p>{tHome('locationArea', { area: locationLabel })}</p>
                )}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}
