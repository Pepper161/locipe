'use client'

import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { useLocale, useTranslations } from 'next-intl'
import { useParams } from 'next/navigation'
import { Link, useRouter } from '@/i18n/navigation'
import { ArrowLeft, Loader2, MapPin, Minus, Plus, Users } from 'lucide-react'
import toast, { Toaster } from 'react-hot-toast'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { IngredientDetailDialog } from '@/components/ingredient-detail-dialog'
import { LanguageSwitcher } from '@/components/language-switcher'
import { NearbyStoresMap } from '@/components/nearby-stores-map'
import { addRecentViewedRecipe } from '@/lib/storage/history'
import type { LocalizedRecipe, NearbyStore, SupportedLocale } from '@/lib/types'

type RecipeDetail = LocalizedRecipe
type RecipeIngredientItem = RecipeDetail['recipeIngredients'][number]
type ImageStatusType = 'NONE' | 'PENDING' | 'READY' | 'FAILED'

function isRemoteImage(url?: string | null) {
  return !!url && /^https?:\/\//i.test(url)
}

export default function RecipeDetailPage() {
  const params = useParams()
  const locale = useLocale() as SupportedLocale
  const t = useTranslations('recipeDetail')
  const tCommon = useTranslations('common')
  const recipeId =
    typeof params?.id === 'string'
      ? params.id
      : Array.isArray(params?.id)
        ? params.id[0]
        : undefined
  const router = useRouter()
  const [recipe, setRecipe] = useState<RecipeDetail | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [imageStatus, setImageStatus] = useState<ImageStatusType>('NONE')
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [imageError, setImageError] = useState<string | null>(null)
  const pollAttemptsRef = useRef(0)
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const hasRequestedImageRef = useRef(false)
  const [servingMultiplier, setServingMultiplier] = useState(1)
  const [isFindingStore, setIsFindingStore] = useState(false)
  const [isLoadingStores, setIsLoadingStores] = useState(false)
  const [nearbyStores, setNearbyStores] = useState<NearbyStore[] | null>(null)
  const [storeError, setStoreError] = useState<string | null>(null)
  const [currentLocation, setCurrentLocation] = useState<{
    latitude: number
    longitude: number
  } | null>(null)
  const [selectedIngredient, setSelectedIngredient] = useState<{
    id: number
    name: string
    aliases: string[]
    imageUrl?: string | null
    imageStatus?: string | null
    imageError?: string | null
  } | null>(null)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const mapsBrowserApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? ''
  const lastCapturedRecipeIdRef = useRef<string | null>(null)

  useEffect(() => {
    const fetchRecipe = async () => {
      try {
        if (!recipeId) {
          throw new Error(t('toasts.missingId'))
        }

        const response = await fetch(
          `/api/recipes/${recipeId}?locale=${encodeURIComponent(locale)}`
        )

        if (!response.ok) {
          throw new Error(t('toasts.fetchFailed'))
        }

        const data = await response.json()
        setRecipe(data.recipe)
        setImageUrl(data.recipe?.imageUrl ?? null)
        setImageStatus(
          (data.recipe?.imageStatus as ImageStatusType) ?? 'NONE'
        )
        setImageError(data.recipe?.imageError ?? null)
        hasRequestedImageRef.current = false
      } catch (error) {
        console.error('Error:', error)
        toast.error(t('toasts.notFound'))
        router.push('/')
      } finally {
        setIsLoading(false)
      }
    }

    if (recipeId) {
      fetchRecipe()
    } else {
      setIsLoading(false)
      toast.error(t('toasts.invalidId'))
      router.push('/')
    }
  }, [locale, recipeId, router, t])

  const applyImageStatus = useCallback(
    (payload: {
      status?: ImageStatusType
      imageUrl?: string | null
      error?: string | null
    }): ImageStatusType => {
      const nextStatus = payload.status ?? 'NONE'
      setImageStatus(nextStatus)
      setImageUrl(payload.imageUrl ?? null)
      setImageError(payload.error ?? null)
      return nextStatus
    },
    []
  )

  const startPollingImage = useCallback(() => {
    if (!recipeId) return
    if (pollAttemptsRef.current >= 10) {
      setImageStatus('FAILED')
      setImageError(tCommon('imageGenerationTimeout'))
      return
    }

    pollAttemptsRef.current += 1
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current)
    }

    pollTimerRef.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/recipes/${recipeId}/generate-image`)
        if (!res.ok) {
          throw new Error('Failed to fetch image generation status')
        }
        const data = await res.json()
        const status = applyImageStatus({
          status: data.status,
          imageUrl: data.imageUrl,
          error: data.error,
        })

        if (status === 'PENDING') {
          startPollingImage()
        }
      } catch (error) {
        console.error('Image polling error', error)
        setImageStatus('FAILED')
        setImageError(tCommon('imageGenerationFailed'))
      }
    }, 3000)
  }, [applyImageStatus, recipeId, tCommon])

  const triggerImageGeneration = useCallback(() => {
    if (!recipeId) return
    pollAttemptsRef.current = 0
    setImageStatus('PENDING')
    setImageError(null)

    const run = async () => {
      try {
        const res = await fetch(`/api/recipes/${recipeId}/generate-image`, {
        method: 'POST',
      })
      if (!res.ok) {
        throw new Error('Failed to request image generation')
      }
      const data = await res.json()
      const status = applyImageStatus({
        status: data.status,
        imageUrl: data.imageUrl,
        error: data.error,
      })

      if (status === 'PENDING') {
        startPollingImage()
      }
    } catch (error) {
      console.error('Image generation trigger error', error)
      setImageStatus('FAILED')
      setImageError(tCommon('imageGenerationFailed'))
    }
    }

    void run()
  }, [applyImageStatus, recipeId, startPollingImage, tCommon])

  useEffect(() => {
    if (!recipeId) return
    if (imageUrl) return
    if (hasRequestedImageRef.current) return
    if (imageStatus === 'NONE' || imageStatus === 'FAILED') {
      hasRequestedImageRef.current = true
      triggerImageGeneration()
    }
  }, [imageStatus, imageUrl, recipeId, triggerImageGeneration])

  useEffect(() => {
    if (!recipeId) return
    if (imageUrl) return
    if (imageStatus === 'PENDING') {
      hasRequestedImageRef.current = true
      startPollingImage()
    }
  }, [imageStatus, imageUrl, recipeId, startPollingImage])

  useEffect(() => {
    return () => {
      if (pollTimerRef.current) {
        clearTimeout(pollTimerRef.current)
      }
    }
  }, [])

  useEffect(() => {
    if (!recipe) return

    const captureKey = `${locale}:${recipe.id}`
    if (lastCapturedRecipeIdRef.current === captureKey) {
      return
    }

    addRecentViewedRecipe({
      locale,
      recipeId: recipe.id,
      recipeName: recipe.name,
      region: recipe.region ?? null,
      imageUrl: recipe.imageUrl ?? null,
    })
    lastCapturedRecipeIdRef.current = captureKey
  }, [locale, recipe])

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-orange-600" />
      </div>
    )
  }

  if (!recipe) {
    return null
  }

  const adjustedServings = recipe.baseServings * servingMultiplier
  const imageErrorMessage = imageError ?? tCommon('imageGenerationFailed')
  const servingsFillPercent = Math.min(100, 18 + Math.max(servingMultiplier - 1, 0) * 22)
  const recipeMeta = [recipe.region, t('spice', { level: recipe.spiceLevel })]
    .filter(Boolean)
    .join(' · ')

  const adjustAmount = (amount?: number | null, unit?: string | null) => {
    if (amount == null) {
      return unit ? unit : t('amountFallback')
    }

    const scaled = amount * servingMultiplier
    const value = Number.isInteger(scaled) ? scaled : Number(scaled.toFixed(2))
    return `${value}${unit ?? ''}`
  }

  const instructionSteps = recipe.instructions
    .split('\n')
    .map((step: string) => step.trim())
    .filter(Boolean)

  const fetchNearbyStores = async (latitude: number, longitude: number) => {
    try {
      setStoreError(null)
      setNearbyStores(null)
      setIsLoadingStores(true)

      const response = await fetch('/api/supermarkets', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ latitude, longitude, locale }),
      })

      if (!response.ok) {
        throw new Error(t('toasts.storesFetchFailed'))
      }

      const data = await response.json()
      const stores: NearbyStore[] = data?.results ?? []
      setNearbyStores(stores)

      if (stores.length > 0) {
        toast.success(t('toasts.storesSuccess'))
      } else {
        toast(t('toasts.storesEmpty'), { icon: 'ℹ️' })
      }
    } catch (error) {
      console.error('fetchNearbyStores error', error)
      setStoreError(t('storeError'))
      toast.error(t('toasts.storesGoogleError'))
    } finally {
      setIsLoadingStores(false)
    }
  }

  const handleFindSupermarkets = () => {
    if (isFindingStore || isLoadingStores) return

    if (!navigator.geolocation) {
      toast.error(t('toasts.locationUnsupported'))
      setStoreError(t('storePermissionError'))
      return
    }

    setIsFindingStore(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        }
        setCurrentLocation(coords)
        setIsFindingStore(false)
        fetchNearbyStores(coords.latitude, coords.longitude)
      },
      () => {
        toast.error(t('toasts.locationFailed'))
        setStoreError(t('toasts.locationFailed'))
        setIsFindingStore(false)
      }
    )
  }

  return (
    <div
      className="min-h-screen"
      style={{
        background:
          'linear-gradient(180deg, #FFF8EF 0%, #FBF8F3 34%, #F5EDE2 100%)',
      }}
    >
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
      <IngredientDetailDialog
        ingredient={selectedIngredient}
        open={isDialogOpen}
        onClose={() => setIsDialogOpen(false)}
      />

      <header
        className="sticky top-0 z-10 backdrop-blur-sm"
        style={{ backgroundColor: '#FFF8EFE6' }}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 md:px-6">
          <Link href="/" className="flex items-center gap-3">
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
          </Link>
          <Suspense fallback={null}>
            <LanguageSwitcher />
          </Suspense>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 md:px-6 md:py-8">
        <div className="space-y-6">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.back()}
            className="rounded-full px-3 text-[#5C5040]"
          >
            <ArrowLeft className="mr-2 h-4 w-4" />
            {t('backButton')}
          </Button>

          <div className="grid gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(320px,0.7fr)]">
            <div className="space-y-6">
              <section className="overflow-hidden rounded-[32px] border border-[#EADFD1] bg-white shadow-[0_18px_50px_rgba(78,56,30,0.12)]">
                <div className="relative h-[360px] w-full bg-[#F5EFE6] md:h-[440px]">
                  {imageUrl ? (
                    <Image
                      src={imageUrl}
                      alt={recipe.name}
                      fill
                      className="object-cover"
                      unoptimized={isRemoteImage(imageUrl)}
                    />
                  ) : imageStatus === 'PENDING' ? (
                    <div className="flex h-full items-center justify-center gap-2 text-sm text-gray-600">
                      <Loader2 className="h-5 w-5 animate-spin text-orange-600" />
                      <span>{tCommon('imageGenerating')}</span>
                    </div>
                  ) : (
                    <div className="flex h-full items-center justify-center text-sm text-gray-500">
                      {tCommon('imagePlaceholder')}
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[rgba(28,25,23,0.78)] via-[rgba(28,25,23,0.2)] to-transparent" />
                  <div className="absolute bottom-0 left-0 right-0 space-y-3 p-5 text-white md:p-7">
                    <div className="flex flex-wrap items-center gap-2">
                      {recipe.region && (
                        <Badge className="rounded-full bg-white/16 px-3 py-1 text-white backdrop-blur-sm">
                          {t('region', { region: recipe.region })}
                        </Badge>
                      )}
                      <Badge className="rounded-full bg-white/16 px-3 py-1 text-white backdrop-blur-sm">
                        {t('spice', { level: recipe.spiceLevel })}
                      </Badge>
                    </div>
                    <div className="space-y-2">
                      <h1 className="text-4xl font-bold leading-tight md:text-5xl">
                        {recipe.name}
                      </h1>
                      {recipe.description && (
                        <p className="max-w-3xl text-sm leading-6 text-white/84 md:text-base">
                          {recipe.description}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </section>

              {imageStatus === 'FAILED' && (
                <p className="text-sm text-red-600">{imageErrorMessage}</p>
              )}

              <section className="rounded-[28px] border border-[#EADFD1] bg-white p-5 shadow-[0_14px_36px_rgba(28,25,23,0.08)] md:p-6">
                <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
                  <div className="space-y-2">
                    <p className="text-lg font-bold" style={{ color: '#44403B' }}>
                      {t('servingsHeading')}
                    </p>
                    <div className="flex items-center gap-2 text-sm" style={{ color: '#666' }}>
                      <Users className="h-4 w-4" />
                      {t('servingsLabel', { count: adjustedServings })}
                    </div>
                    <div className="flex items-center gap-3 pt-2">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setServingMultiplier(Math.max(1, servingMultiplier - 1))}
                        disabled={servingMultiplier <= 1}
                        className="h-11 w-11 rounded-full bg-[#F5F1EA] hover:bg-[#EFE6D9]"
                      >
                        <Minus className="h-4 w-4" style={{ color: '#666' }} />
                      </Button>
                      <div className="h-2 flex-1 rounded-full bg-[#F1ECE5]">
                        <div
                          className="h-2 rounded-full"
                          style={{
                            width: `${servingsFillPercent}%`,
                            backgroundColor: '#FF8904',
                          }}
                        />
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setServingMultiplier(servingMultiplier + 1)}
                        className="h-11 w-11 rounded-full bg-[#E87722] hover:bg-[#d96f1f]"
                      >
                        <Plus className="h-4 w-4 text-white" />
                      </Button>
                    </div>
                  </div>
                  <div className="rounded-full bg-[#FFF7ED] px-4 py-2 text-base font-bold text-[#E87722]">
                    {t('servingsLabel', { count: adjustedServings })}
                  </div>
                </div>
              </section>

              <section className="overflow-hidden rounded-[28px] border border-[#EADFD1] bg-white shadow-[0_14px_36px_rgba(28,25,23,0.08)]">
                <div className="border-b px-5 py-5 md:px-6" style={{ borderColor: '#F0F0F0' }}>
                  <div className="space-y-1">
                    <h3 className="text-xl font-bold" style={{ color: '#2C2C2C' }}>
                      {t('ingredientsHeading')}
                    </h3>
                    <p className="text-sm" style={{ color: '#8A8173' }}>
                      {recipeMeta}
                    </p>
                  </div>
                </div>
                <div className="px-5 py-4 md:px-6 md:py-5">
                  <ul className="space-y-3">
                    {recipe.recipeIngredients.map((item: RecipeIngredientItem, index: number) => (
                      <li
                        key={`${item.ingredient.name}-${index}`}
                        className="flex items-start justify-between gap-4 border-b py-3 last:border-0"
                        style={{ borderColor: '#F0F0F0' }}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedIngredient({
                              id: item.ingredient.id,
                              name: item.ingredient.name,
                              aliases: item.ingredient.aliases,
                              imageUrl: item.ingredient.imageUrl,
                              imageStatus: item.ingredient.imageStatus,
                              imageError: item.ingredient.imageError,
                            })
                            setIsDialogOpen(true)
                          }}
                          className="text-left font-medium capitalize hover:underline"
                          style={{ color: '#2C2C2C' }}
                        >
                          {item.ingredient.name}
                          {item.note && (
                            <span className="ml-2 text-sm" style={{ color: '#999' }}>
                              ({item.note})
                            </span>
                          )}
                        </button>
                        <span className="text-right font-medium" style={{ color: '#666' }}>
                          {adjustAmount(item.amount, item.unit)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>

              <section className="overflow-hidden rounded-[28px] border border-[#EADFD1] bg-white shadow-[0_14px_36px_rgba(28,25,23,0.08)]">
                <div className="border-b px-5 py-5 md:px-6" style={{ borderColor: '#F0F0F0' }}>
                  <h3 className="text-xl font-bold" style={{ color: '#2C2C2C' }}>
                    {t('instructionsHeading')}
                  </h3>
                </div>
                <div className="px-5 py-5 md:px-6">
                  <ol className="space-y-5">
                    {instructionSteps.map((step: string, index: number) => (
                      <li key={`${step}-${index}`} className="flex gap-4">
                        <div
                          className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-sm font-bold"
                          style={{ backgroundColor: '#F5EFE6', color: '#E87722' }}
                        >
                          {index + 1}
                        </div>
                        <div className="flex-1 space-y-2">
                          <p
                            className="text-base leading-8"
                            style={{ color: '#2C2C2C' }}
                          >
                            {step}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              </section>
            </div>

            <aside className="space-y-6 xl:sticky xl:top-24 xl:self-start">
              <section className="rounded-[28px] border border-[#EADFD1] bg-white p-5 shadow-[0_14px_36px_rgba(28,25,23,0.08)]">
                <div className="flex items-center gap-4">
                  <div className="relative h-20 w-20 overflow-hidden rounded-[20px] bg-[#F5EFE6]">
                    {imageUrl ? (
                      <Image
                        src={imageUrl}
                        alt={recipe.name}
                        fill
                        className="object-cover"
                        unoptimized={isRemoteImage(imageUrl)}
                      />
                    ) : null}
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-xl font-bold" style={{ color: '#292524' }}>
                      {recipe.name}
                    </h2>
                    <p className="text-sm" style={{ color: '#8A8173' }}>
                      {recipeMeta}
                    </p>
                  </div>
                </div>
              </section>

              <section className="space-y-4 rounded-[28px] border border-[#EADFD1] bg-white p-5 shadow-[0_14px_36px_rgba(28,25,23,0.08)]">
                <div>
                  <h3 className="mb-1 text-xl font-bold" style={{ color: '#2C2C2C' }}>
                    {t('shoppingHeading')}
                  </h3>
                  <p className="text-sm leading-6" style={{ color: '#666' }}>
                    {t('shoppingDescription')}
                  </p>
                </div>
                <Button
                  onClick={handleFindSupermarkets}
                  disabled={isFindingStore || isLoadingStores}
                  className="h-12 w-full justify-center gap-2 rounded-2xl shadow-[0_14px_30px_rgba(232,119,34,0.22)]"
                  style={{ backgroundColor: '#E87722', color: 'white' }}
                >
                  <MapPin className="h-4 w-4" />
                  {isFindingStore
                    ? t('findStoresButtonLocating')
                    : isLoadingStores
                      ? t('findStoresButtonSearching')
                      : t('findStoresButtonIdle')}
                </Button>
                {storeError && (
                  <p className="text-sm" style={{ color: '#D14343' }}>
                    {storeError}
                  </p>
                )}
                {isLoadingStores && (
                  <p className="text-sm" style={{ color: '#666' }}>
                    {t('storeFetching')}
                  </p>
                )}
                {nearbyStores &&
                  nearbyStores.length === 0 &&
                  !isLoadingStores &&
                  !storeError && (
                    <p className="text-sm" style={{ color: '#666' }}>
                      {t('storeEmpty')}
                    </p>
                  )}
                {nearbyStores && nearbyStores.length > 0 && (
                  <div className="space-y-4 pt-1">
                    {mapsBrowserApiKey && (
                      <NearbyStoresMap
                        apiKey={mapsBrowserApiKey}
                        stores={nearbyStores}
                        userLocation={currentLocation}
                      />
                    )}
                    <ul className="space-y-3">
                      {nearbyStores.map((store) => (
                        <li
                          key={store.placeId ?? store.name}
                          className="rounded-2xl border p-4"
                          style={{ borderColor: '#F0F0F0', backgroundColor: '#FFFDF9' }}
                        >
                          <div className="flex items-start justify-between gap-4">
                            <div className="space-y-1">
                              <p className="font-semibold" style={{ color: '#2C2C2C' }}>
                                {store.name}
                              </p>
                              {store.address && (
                                <p className="text-sm leading-6" style={{ color: '#666' }}>
                                  {store.address}
                                </p>
                              )}
                              <div className="flex flex-wrap gap-3 text-xs" style={{ color: '#8A8A8A' }}>
                                {store.rating !== null && (
                                  <span>
                                    {t('rating', {
                                      rating: store.rating.toFixed(1),
                                      count: store.userRatingsTotal ?? 0,
                                    })}
                                  </span>
                                )}
                                {store.openNow !== null && (
                                  <span>
                                    {store.openNow ? t('openStatusOpen') : t('openStatusClosed')}
                                  </span>
                                )}
                              </div>
                            </div>
                            {store.mapUrl && (
                              <Button
                                asChild
                                size="sm"
                                variant="outline"
                                className="h-8 rounded-full px-3"
                                style={{ borderColor: '#E87722', color: '#E87722' }}
                              >
                                <a href={store.mapUrl} target="_blank" rel="noopener noreferrer">
                                  {t('mapLink')}
                                </a>
                              </Button>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            </aside>
          </div>

          <div className="flex justify-center pt-2">
            <Button
              size="lg"
              asChild
              className="h-14 w-full max-w-xl rounded-2xl shadow-[0_14px_30px_rgba(232,119,34,0.22)]"
              style={{ backgroundColor: '#E87722', color: 'white' }}
            >
              <Link href="/">{tCommon('findAnother')}</Link>
            </Button>
          </div>
        </div>
      </main>
    </div>
  )
}
