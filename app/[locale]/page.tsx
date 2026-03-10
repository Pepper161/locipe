'use client'

import { useState, useRef, useEffect } from 'react'
import Image from 'next/image'
import { ArrowRight, Camera, Compass, MapPin, Search } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { Link, useRouter } from '@/i18n/navigation'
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
    <div
      className="min-h-screen"
      style={{
        background:
          'linear-gradient(180deg, #FFF8EF 0%, #FBF8F3 42%, #F6F0E6 100%)',
      }}
    >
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
        style={{ backgroundColor: '#FFF8EFE6' }}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 md:px-6">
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

      <main className="mx-auto max-w-6xl px-4 pb-10 pt-4 md:px-6">
        <div className="space-y-6">
          <section className="grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
            <div className="overflow-hidden rounded-[2rem] border border-[#F0E7DA] bg-[linear-gradient(135deg,_rgba(255,247,237,0.98)_0%,_rgba(251,248,243,0.98)_55%,_rgba(255,237,212,0.9)_100%)] p-5 shadow-[0_20px_48px_rgba(28,25,23,0.08)] md:p-6">
              <div className="space-y-5">
                <div className="space-y-3">
                  <p
                    className="text-[11px] font-semibold uppercase tracking-[0.28em]"
                    style={{ color: '#9C7A56' }}
                  >
                    {tHome('eyebrow')}
                  </p>
                  <h2 className="text-[2rem] font-bold leading-tight md:text-[2.35rem]" style={{ color: '#2C2C2C' }}>
                    {tHome.rich('heroTitle', {
                      highlight: (chunks) => (
                        <span style={{ color: '#E87722' }}>{chunks}</span>
                      ),
                      br: () => <br />,
                    })}
                  </h2>
                  <p className="max-w-xl text-sm leading-6 md:text-base" style={{ color: '#6B6255' }}>
                    {tHome('heroSubtitle')}
                  </p>
                </div>

                <Link
                  href="/recipes"
                  className="flex items-center gap-3 rounded-[1.25rem] border border-[#E9DDCF] bg-white px-4 py-4 text-left shadow-sm transition-colors hover:border-[#F3C998] hover:bg-[#FFFDF9]"
                >
                  <span className="flex size-10 items-center justify-center rounded-2xl bg-[#FFF1DC] text-[#E87722]">
                    <Search className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-[#2C2C2C]">
                      {tHome('browseCardTitle')}
                    </span>
                    <span className="mt-1 block text-sm text-[#6B6255]">
                      {tHome('browseCardDescription')}
                    </span>
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-[#9C7A56]" />
                </Link>

                <div className="grid gap-3 md:grid-cols-2">
                  <div className="overflow-hidden rounded-[1.75rem] bg-gradient-to-r from-[#FF6900] via-[#FF8A05] to-[#FFB900] p-4 text-white shadow-[0_18px_40px_rgba(232,119,34,0.24)]">
                    <div className="flex items-start justify-between gap-3">
                      <span className="flex size-11 items-center justify-center rounded-2xl bg-white/18">
                        <Camera className="h-5 w-5" />
                      </span>
                      <span className="rounded-full bg-white/18 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em]">
                        {tHome('scanBadge')}
                      </span>
                    </div>
                    <div className="mt-8 space-y-2">
                      <h3 className="text-lg font-bold">{tHome('scanCardTitle')}</h3>
                      <p className="text-sm leading-6 text-white/85">
                        {tHome('scanCardDescription')}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-[1.75rem] border border-[#E9DDCF] bg-white/90 p-4 shadow-sm">
                    <div className="flex size-11 items-center justify-center rounded-2xl bg-[#FFF1DC] text-[#E87722]">
                      <Compass className="h-5 w-5" />
                    </div>
                    <div className="mt-8 space-y-2">
                      <h3 className="text-lg font-bold text-[#2C2C2C]">
                        {tHome('discoverCardTitle')}
                      </h3>
                      <p className="text-sm leading-6 text-[#6B6255]">
                        {tHome('discoverCardDescription')}
                      </p>
                    </div>
                    <div className="mt-4">
                      <Button
                        asChild
                        variant="outline"
                        className="h-11 rounded-full border-[#E9DDCF] bg-white px-4 text-[#5C5040] hover:bg-[#FFF8EF]"
                      >
                        <Link href="/recipes">{tHome('discoverCardCta')}</Link>
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div className="rounded-[2rem] border border-[#E9DDCF] bg-white/85 px-4 py-4 shadow-sm backdrop-blur-sm md:px-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#2C2C2C]">
                      {tHome('locationCardTitle')}
                    </p>
                    <p className="mt-1 text-sm leading-6 text-[#6B6255]">
                      {tHome('locationCardDescription')}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleUseLocation}
                    disabled={isLocating}
                    className="inline-flex items-center gap-2 rounded-full border border-[#E9DDCF] bg-white px-4 text-sm text-[#666] hover:bg-[#FFF8EF]"
                  >
                    <MapPin className="h-4 w-4" />
                    {isLocating ? tHome('locationButtonLoading') : tHome('locationButtonIdle')}
                  </Button>
                </div>
                {location && (
                  <div
                    className="mt-3 space-y-1 rounded-2xl bg-[#F8F3EC] px-3 py-3 text-xs text-pretty"
                    style={{ color: '#7A7266' }}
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

              <div className="rounded-[2rem] border border-[#E9DDCF] bg-[#F8F3EC] px-4 py-4 shadow-sm">
                <p className="text-sm font-semibold text-[#2C2C2C]">
                  {tHome('flowCardTitle')}
                </p>
                <div className="mt-3 grid gap-3 sm:grid-cols-3 xl:grid-cols-1">
                  <div className="rounded-2xl bg-white px-3 py-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#C2410C]">1</p>
                    <p className="mt-2 text-sm font-semibold text-[#2C2C2C]">
                      {tHome('flowStepScanTitle')}
                    </p>
                    <p className="mt-1 text-sm leading-6 text-[#6B6255]">
                      {tHome('flowStepScanDescription')}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-white px-3 py-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#C2410C]">2</p>
                    <p className="mt-2 text-sm font-semibold text-[#2C2C2C]">
                      {tHome('flowStepMatchTitle')}
                    </p>
                    <p className="mt-1 text-sm leading-6 text-[#6B6255]">
                      {tHome('flowStepMatchDescription')}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-white px-3 py-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#C2410C]">3</p>
                    <p className="mt-2 text-sm font-semibold text-[#2C2C2C]">
                      {tHome('flowStepCookTitle')}
                    </p>
                    <p className="mt-1 text-sm leading-6 text-[#6B6255]">
                      {tHome('flowStepCookDescription')}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="rounded-[2rem] border border-[#F0E7DA] bg-white/85 p-4 shadow-[0_18px_48px_rgba(28,25,23,0.08)] md:p-5">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div className="space-y-2">
                <p
                  className="text-[11px] font-semibold uppercase tracking-[0.24em]"
                  style={{ color: '#9C7A56' }}
                >
                  {tHome('scanBadge')}
                </p>
                <h3 className="text-xl font-bold text-[#2C2C2C] md:text-2xl">
                  {tHome('scanSectionTitle')}
                </h3>
                <p className="max-w-2xl text-sm leading-6 text-[#6B6255]">
                  {tHome('scanSectionDescription')}
                </p>
              </div>
              <Button
                asChild
                variant="outline"
                className="h-11 rounded-full border-[#E9DDCF] bg-white px-4 text-[#5C5040] hover:bg-[#FFF8EF]"
              >
                <Link href="/recipes">{tHome('browseCardTitle')}</Link>
              </Button>
            </div>

            <div className="mt-5">
              <ImageUpload onImageSelect={handleImageSelect} isLoading={isLoading} />
            </div>

            {apiError && (
              <div className="mt-4 rounded-[24px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 shadow-sm">
                <p className="font-semibold">{apiError.message}</p>
                {typeof apiError.status === 'number' && (
                  <p>HTTP {apiError.status}</p>
                )}
                {apiError.requestId && (
                  <p>Request ID: {apiError.requestId}</p>
                )}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  )
}
