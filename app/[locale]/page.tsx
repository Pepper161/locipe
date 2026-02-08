'use client'

import { useState, useRef, useEffect } from 'react'
import Image from 'next/image'
import { MapPin } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { useRouter } from '@/i18n/navigation'
import toast, { Toaster } from 'react-hot-toast'
import { ImageUpload } from '@/components/image-upload'
import { Button } from '@/components/ui/button'
import { ClientErrorNotice } from '@/components/client-error-notice'
import { LanguageSwitcher } from '@/components/language-switcher'
import { UploadProgress } from '@/components/upload-progress'

export default function Home() {
  const router = useRouter()
  const locale = useLocale()
  const isJapaneseLocale = locale === 'ja'
  const tHome = useTranslations('home')
  const [isLoading, setIsLoading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [targetProgress, setTargetProgress] = useState(0)
  const [currentStep, setCurrentStep] = useState<'uploading' | 'identifying' | 'searching'>('uploading')
  const [isLocating, setIsLocating] = useState(false)
  const [location, setLocation] = useState<{ latitude: number; longitude: number } | null>(null)
  const [locationLabel, setLocationLabel] = useState<string | null>(null)
  const [isResolvingLocationLabel, setIsResolvingLocationLabel] = useState(false)
  const progressIntervalRef = useRef<NodeJS.Timeout | null>(null)
  const currentProgressRef = useRef(0)

  // Dynamic progress animation with smoother easing
  useEffect(() => {
    if (isLoading) {
      progressIntervalRef.current = setInterval(() => {
        setUploadProgress((current) => {
          if (current < targetProgress) {
            const remaining = targetProgress - current
            // Easing function: faster at the start, slower near the target
            const increment = remaining > 10 
              ? Math.random() * 1.5 + 0.8 // 0.8-2.3 when far from target
              : Math.random() * 0.5 + 0.2 // 0.2-0.7 when close to target
            const newProgress = Math.min(current + increment, targetProgress)
            currentProgressRef.current = newProgress
            return newProgress
          }
          currentProgressRef.current = current
          return current
        })
      }, 80) // Slightly faster update interval
    } else {
      if (progressIntervalRef.current) {
        clearInterval(progressIntervalRef.current)
        progressIntervalRef.current = null
      }
      setUploadProgress(0)
      setTargetProgress(0)
      currentProgressRef.current = 0
    }

    return () => {
      if (progressIntervalRef.current) {
        clearInterval(progressIntervalRef.current)
      }
    }
  }, [isLoading, targetProgress])

  const waitForProgress = (target: number) => {
    return new Promise<void>((resolve) => {
      const checkProgress = () => {
        if (currentProgressRef.current >= target - 1) {
          resolve()
        } else {
          setTimeout(checkProgress, 100)
        }
      }
      checkProgress()
    })
  }

  const handleImageSelect = async (file: File, hints?: string) => {
    setIsLoading(true)
    setUploadProgress(0)
    setCurrentStep('uploading')

    try {
      // Step 1: Uploading image (0-30%)
      setTargetProgress(15)
      await new Promise(resolve => setTimeout(resolve, 300))
      
      const formData = new FormData()
      formData.append('image', file)
      if (hints) {
        formData.append('hints', hints)
      }
      if (location) {
        formData.append('latitude', String(location.latitude))
        formData.append('longitude', String(location.longitude))
      }
      
      setTargetProgress(30)
      await waitForProgress(30)

      // Step 2: Identifying ingredient (30-75%)
      setCurrentStep('identifying')
      setTargetProgress(35)
      
      // Start API call
      const apiPromise = fetch('/api/identify-ingredient', {
        method: 'POST',
        body: formData,
      })

      // Keep progress moving continuously while API is processing
      let apiCompleted = false
      const progressPromise = (async () => {
        // Smooth increments from 35% to 72%
        const targets = [38, 41, 44, 47, 50, 53, 56, 59, 62, 65, 67, 69, 71, 72]
        for (const target of targets) {
          if (apiCompleted) break
          await new Promise(resolve => setTimeout(resolve, 180))
          setTargetProgress(target)
        }
        // If API still running, keep moving slowly toward 74%
        while (!apiCompleted && currentProgressRef.current < 74.5) {
          await new Promise(resolve => setTimeout(resolve, 250))
          if (!apiCompleted) {
            setTargetProgress(Math.min(currentProgressRef.current + 0.3, 74.5))
          }
        }
      })()

      const response = await apiPromise
      apiCompleted = true
      
      // Don't wait for progress promise, move forward immediately
      setTargetProgress(75)
      await waitForProgress(75)

      if (!response.ok) {
        throw new Error(tHome('toasts.identifyFailed'))
      }

      const data = await response.json()

      // Step 3: Searching for recipes (75-100%)
      setCurrentStep('searching')
      setTargetProgress(78)

      const matchedIngredient =
        data?.ingredient?.name ??
        data?.ingredientName ??
        data?.gemini?.ingredientName ??
        data?.gemini?.alternatives?.[0]

      if (!matchedIngredient) {
        toast.error(tHome('toasts.missingResult'))
        return
      }

      const geminiJaName = data?.gemini?.ingredientNameJa
      const geminiEnName =
        data?.gemini?.ingredientName ??
        matchedIngredient
      const displayName = isJapaneseLocale
        ? geminiJaName ?? data?.ingredient?.name ?? matchedIngredient
        : data?.ingredient?.name ?? geminiEnName ?? geminiJaName ?? matchedIngredient
      const geminiDescription = data?.gemini?.description
      const geminiDescriptionJa = data?.gemini?.descriptionJa
      const geminiDescriptionEn = data?.gemini?.descriptionEn
      const geminiConfidence =
        typeof data?.gemini?.confidence === 'number'
          ? data.gemini.confidence
          : undefined

      // Continue progress smoothly
      setTargetProgress(88)
      await new Promise(resolve => setTimeout(resolve, 200))
      setTargetProgress(94)
      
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
      if (geminiDescriptionJa) {
        searchParams.set('descriptionJa', geminiDescriptionJa)
      }
      if (geminiDescriptionEn) {
        searchParams.set('descriptionEn', geminiDescriptionEn)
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

      // Final push to 100%
      setTargetProgress(100)
      await waitForProgress(100)

      const targetPath = searchParams.toString()
        ? `/results?${searchParams.toString()}`
        : '/results'

      // Navigate while keeping the progress overlay visible
      router.push(targetPath)
      // Keep loading state for a brief moment to ensure smooth transition
      await new Promise(resolve => setTimeout(resolve, 500))
    } catch (error) {
      console.error('Error:', error)
      toast.error(tHome('toasts.genericError'))
    } finally {
      setIsLoading(false)
      setUploadProgress(0)
      setTargetProgress(0)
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
      
      {isLoading && (
        <UploadProgress progress={uploadProgress} currentStep={currentStep} />
      )}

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
