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
  const tCommon = useTranslations('common')
  const [isLoading, setIsLoading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [targetProgress, setTargetProgress] = useState(0)
  const [currentStep, setCurrentStep] = useState<
    'uploading' | 'identifying' | 'receivingResult' | 'searching'
  >('uploading')
  const [isWaitingForIdentifyResponse, setIsWaitingForIdentifyResponse] =
    useState(false)
  const [showIdentifyDelayHint, setShowIdentifyDelayHint] = useState(false)
  const [isLocating, setIsLocating] = useState(false)
  const [location, setLocation] = useState<{ latitude: number; longitude: number } | null>(null)
  const [locationLabel, setLocationLabel] = useState<string | null>(null)
  const [isResolvingLocationLabel, setIsResolvingLocationLabel] = useState(false)
  const progressIntervalRef = useRef<NodeJS.Timeout | null>(null)
  const currentProgressRef = useRef(0)
  const [apiError, setApiError] = useState<{
    message: string
    requestId?: string
    status?: number
  } | null>(null)

  // Dynamic progress animation
  useEffect(() => {
    if (isLoading) {
      progressIntervalRef.current = setInterval(() => {
        setUploadProgress((current) => {
          if (current < targetProgress) {
            const increment = Math.random() * 2 + 0.5 // Random increment between 0.5-2.5
            const newProgress = Math.min(current + increment, targetProgress)
            currentProgressRef.current = newProgress
            return newProgress
          }
          currentProgressRef.current = current
          return current
        })
      }, 100)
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

  useEffect(() => {
    if (!isWaitingForIdentifyResponse) {
      setShowIdentifyDelayHint(false)
      return
    }

    const timeoutId = window.setTimeout(() => {
      setShowIdentifyDelayHint(true)
    }, 4000)

    return () => {
      window.clearTimeout(timeoutId)
    }
  }, [isWaitingForIdentifyResponse])

  useEffect(() => {
    if (!isWaitingForIdentifyResponse) return

    const intervalId = window.setInterval(() => {
      setTargetProgress((current) => Math.min(Math.max(current, 66) + 1, 75))
    }, 900)

    return () => {
      window.clearInterval(intervalId)
    }
  }, [isWaitingForIdentifyResponse])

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
    setIsWaitingForIdentifyResponse(false)
    setShowIdentifyDelayHint(false)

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

      // Step 2: Identifying ingredient (30-70%)
      setCurrentStep('identifying')
      setTargetProgress(40)
      
      // Start API call and gradually increase progress during the call
      const apiPromise = fetch('/api/identify-ingredient', {
        method: 'POST',
        body: formData,
      })

      // Gradually increase progress while API is processing (more granular steps)
      const progressPromise = (async () => {
        await new Promise(resolve => setTimeout(resolve, 250))
        setTargetProgress(48)
        await new Promise(resolve => setTimeout(resolve, 250))
        setTargetProgress(54)
        await new Promise(resolve => setTimeout(resolve, 250))
        setTargetProgress(60)
        await new Promise(resolve => setTimeout(resolve, 250))
        setTargetProgress(66)
      })()

      await progressPromise
      setCurrentStep('receivingResult')
      setIsWaitingForIdentifyResponse(true)

      const response = await apiPromise
      setIsWaitingForIdentifyResponse(false)

      type IdentifyGemini = {
        ingredientName?: string
        ingredientNameJa?: string
        alternatives?: string[]
        description?: string
        descriptionJa?: string
        descriptionEn?: string
        confidence?: number
      }
      type IdentifyResponse = {
        ingredient?: { name?: string }
        ingredientName?: string
        gemini?: IdentifyGemini
        recipes?: unknown[]
        ingredientId?: number
        generationPending?: boolean
        generationRequestId?: number
      }
      type ApiErrorPayload = {
        ok?: boolean
        error?: { message?: string; requestId?: string }
      }
      let data: (IdentifyResponse & ApiErrorPayload) | null = null
      try {
        data = (await response.json()) as IdentifyResponse
      } catch {
        data = null
      }

      if (!response.ok && !(Array.isArray(data?.recipes) && data.recipes.length > 0)) {
        const message =
          data?.error?.message ?? tHome('toasts.identifyFailed')
        const requestId = data?.error?.requestId
        setApiError({ message, requestId, status: response.status })
        toast.error(
          requestId ? `${message} (ID: ${requestId})` : message
        )
        return
      }
      setApiError(null)

      setTargetProgress(70)
      await waitForProgress(70)

      // Step 3: Searching for recipes (70-100%)
      setCurrentStep('searching')
      setTargetProgress(80)

      const fallbackIngredient = tCommon('ingredientFallback')
      const matchedIngredient =
        data?.ingredient?.name ??
        data?.ingredientName ??
        data?.gemini?.ingredientName ??
        data?.gemini?.alternatives?.[0] ??
        (Array.isArray(data?.recipes) && data.recipes.length > 0
          ? fallbackIngredient
          : undefined)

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

      await new Promise(resolve => setTimeout(resolve, 300))
      setTargetProgress(90)
      await waitForProgress(90)
      
      toast.success(tHome('toasts.identified', { name: displayName }))

      const recipes = data?.recipes ?? []
      if (recipes.length === 0) {
        toast(tHome('toasts.noRecipes'))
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
      if (typeof data?.ingredientId === 'number') {
        searchParams.set('ingredientId', data.ingredientId.toString())
      }
      if (typeof data?.generationRequestId === 'number') {
        searchParams.set('generationRequestId', data.generationRequestId.toString())
      }
      if (typeof data?.generationPending === 'boolean') {
        searchParams.set('generationPending', data.generationPending ? '1' : '0')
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
      await new Promise(resolve => setTimeout(resolve, 300))

      const targetPath = searchParams.toString()
        ? `/results?${searchParams.toString()}`
        : '/results'

      router.push(targetPath)
    } catch (error) {
      console.error('Error:', error)
      setIsWaitingForIdentifyResponse(false)
      const message = tHome('toasts.genericError')
      setApiError({ message })
      toast.error(message)
    } finally {
      setIsLoading(false)
      setUploadProgress(0)
      setTargetProgress(0)
      setIsWaitingForIdentifyResponse(false)
      setShowIdentifyDelayHint(false)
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
      <Toaster
        position="top-center"
        toastOptions={{
          duration: 5000,
          success: {
            duration: 5000,
            style: {
              background: '#10B981',
              color: '#fff',
              padding: '16px',
              fontSize: '16px',
              fontWeight: '500',
            },
            iconTheme: {
              primary: '#fff',
              secondary: '#10B981',
            },
          },
          error: {
            duration: 6000,
            style: {
              background: '#EF4444',
              color: '#fff',
              padding: '16px',
              fontSize: '16px',
              fontWeight: '500',
            },
            iconTheme: {
              primary: '#fff',
              secondary: '#EF4444',
            },
          },
        }}
      />
      
      {isLoading && (
        <UploadProgress
          progress={uploadProgress}
          currentStep={currentStep}
          isIndeterminate={isWaitingForIdentifyResponse}
          showDelayHint={showIdentifyDelayHint}
        />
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
          {apiError && (
            <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              <p className="font-semibold">{apiError.message}</p>
              {typeof apiError.status === 'number' && (
                <p>HTTP {apiError.status}</p>
              )}
              {apiError.requestId && (
                <p>Request ID: {apiError.requestId}</p>
              )}
            </div>
          )}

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
