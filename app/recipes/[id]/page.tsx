'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Image from 'next/image'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { NearbyStoresMap } from '@/components/nearby-stores-map'
import { IngredientDetailDialog } from '@/components/ingredient-detail-dialog'
import { ArrowLeft, Loader2, Users, Plus, Minus, MapPin } from 'lucide-react'
import toast, { Toaster } from 'react-hot-toast'
import type { RecipeWithIngredients, NearbyStore } from '@/lib/types'

type RecipeDetail = RecipeWithIngredients
type RecipeIngredientItem = RecipeDetail['recipeIngredients'][number]

export default function RecipeDetailPage() {
  const params = useParams()
  const recipeId =
    typeof params?.id === 'string'
      ? params.id
      : Array.isArray(params?.id)
        ? params.id[0]
        : undefined
  const router = useRouter()
  const [recipe, setRecipe] = useState<RecipeDetail | null>(null)
  const [isLoading, setIsLoading] = useState(true)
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
    name: string
    aliases: string[]
    imageUrl?: string | null
  } | null>(null)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const mapsBrowserApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? ''

  useEffect(() => {
    const fetchRecipe = async () => {
      try {
        if (!recipeId) {
          throw new Error('レシピIDが見つかりません')
        }

        const response = await fetch(`/api/recipes/${recipeId}`)

        if (!response.ok) {
          throw new Error('レシピの取得に失敗しました')
        }

        const data = await response.json()
        setRecipe(data.recipe)
      } catch (error) {
        console.error('Error:', error)
        toast.error('レシピが見つかりませんでした')
        router.push('/')
      } finally {
        setIsLoading(false)
      }
    }

    if (recipeId) {
      fetchRecipe()
    } else {
      setIsLoading(false)
      toast.error('レシピIDが不正です')
      router.push('/')
    }
  }, [recipeId, router])

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-orange-600" />
      </div>
    )
  }

  if (!recipe) {
    return null
  }

  const adjustedServings = recipe.baseServings * servingMultiplier

  const adjustAmount = (amount?: number | null, unit?: string | null) => {
    if (amount == null) {
      return unit ? unit : '適量'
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
        body: JSON.stringify({ latitude, longitude }),
      })

      if (!response.ok) {
        throw new Error('周辺のスーパー情報を取得できませんでした')
      }

      const data = await response.json()
      const stores: NearbyStore[] = data?.results ?? []
      setNearbyStores(stores)

      if (stores.length > 0) {
        toast.success('近くのスーパー候補を取得しました')
      } else {
        toast('周辺でスーパー情報が見つかりませんでした', {
          icon: 'ℹ️',
        })
      }
    } catch (error) {
      console.error('fetchNearbyStores error', error)
      setStoreError('周辺のスーパー情報を取得できませんでした')
      toast.error('Googleマップの検索に失敗しました')
    } finally {
      setIsLoadingStores(false)
    }
  }

  const handleFindSupermarkets = () => {
    if (isFindingStore || isLoadingStores) return

    if (!navigator.geolocation) {
      toast.error('このブラウザでは位置情報を取得できません')
      setStoreError('位置情報が許可されていないため検索できません')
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
        toast.error('位置情報の取得に失敗しました')
        setStoreError('位置情報の取得に失敗しました')
        setIsFindingStore(false)
      }
    )
  }

  return (
    <div className="min-h-screen" style={{ backgroundColor: '#FBF8F3' }}>
      <Toaster position="top-center" />
      <IngredientDetailDialog
        ingredient={selectedIngredient}
        open={isDialogOpen}
        onClose={() => setIsDialogOpen(false)}
      />

      <header className="sticky top-0 z-10 backdrop-blur-sm" style={{ backgroundColor: '#FBF8F3E6' }}>
        <div className="max-w-6xl mx-auto px-6 py-4">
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
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-10">
        <div className="space-y-8">
          <Button variant="ghost" size="sm" onClick={() => router.back()}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            検索結果に戻る
          </Button>

          {recipe.imageUrl && (
            <div className="relative w-full h-80 rounded-lg overflow-hidden bg-gray-100">
              <Image
                src={recipe.imageUrl}
                alt={recipe.name}
                fill
                className="object-cover"
              />
            </div>
          )}

          <div className="space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-4xl font-bold mb-2">{recipe.name}</h1>
                {recipe.region && (
                  <p className="text-lg text-muted-foreground">
                    地域: {recipe.region}
                  </p>
                )}
              </div>
              <Badge variant="secondary" className="text-base py-2 px-3">
                辛さ 🌶 {recipe.spiceLevel}
              </Badge>
            </div>

            {recipe.description && (
              <p className="text-lg">{recipe.description}</p>
            )}
          </div>

          <div className="rounded-2xl overflow-hidden" style={{ backgroundColor: '#FFF' }}>
            <div className="px-6 py-5 border-b" style={{ borderColor: '#F0F0F0' }}>
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-bold" style={{ color: '#2C2C2C' }}>材料</h3>
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2 text-sm" style={{ color: '#666' }}>
                    <Users className="h-4 w-4" />
                    {adjustedServings}人前
                  </div>
                  <div className="flex items-center gap-2 rounded-lg p-1" style={{ backgroundColor: '#F5EFE6' }}>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setServingMultiplier(Math.max(1, servingMultiplier - 1))}
                      disabled={servingMultiplier <= 1}
                      className="h-7 w-7 p-0 hover:bg-transparent"
                    >
                      <Minus className="h-4 w-4" style={{ color: '#666' }} />
                    </Button>
                    <span className="text-base font-semibold min-w-[2rem] text-center" style={{ color: '#2C2C2C' }}>
                      {servingMultiplier}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setServingMultiplier(servingMultiplier + 1)}
                      className="h-7 w-7 p-0 hover:bg-transparent"
                    >
                      <Plus className="h-4 w-4" style={{ color: '#666' }} />
                    </Button>
                  </div>
                </div>
              </div>
            </div>
            <div className="px-6 py-5">
              <ul className="space-y-3">
                {recipe.recipeIngredients.map((item: RecipeIngredientItem, index: number) => (
                  <li key={index} className="flex justify-between items-start py-2 border-b last:border-0" style={{ borderColor: '#F0F0F0' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedIngredient({
                          name: item.ingredient.name,
                          aliases: item.ingredient.aliases,
                          imageUrl: item.ingredient.imageUrl,
                        })
                        setIsDialogOpen(true)
                      }}
                      className="font-medium capitalize text-left hover:underline"
                      style={{ color: '#2C2C2C' }}
                    >
                      {item.ingredient.name}
                      {item.note && (
                        <span className="text-sm ml-2" style={{ color: '#999' }}>
                          ({item.note})
                        </span>
                      )}
                    </button>
                    <span style={{ color: '#666' }}>
                      {adjustAmount(item.amount, item.unit)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="rounded-2xl p-6 space-y-3" style={{ backgroundColor: '#FFF' }}>
            <div>
              <h3 className="text-xl font-bold mb-1" style={{ color: '#2C2C2C' }}>食材の買い出し</h3>
              <p className="text-sm" style={{ color: '#666' }}>
                Googleマップで近くのスーパーを開き、必要な食材をまとめて探しましょう。
              </p>
            </div>
            <Button
              onClick={handleFindSupermarkets}
              disabled={isFindingStore || isLoadingStores}
              className="w-full justify-center gap-2 rounded-xl"
              style={{ backgroundColor: '#E87722', color: 'white' }}
            >
              <MapPin className="h-4 w-4" />
              {isFindingStore
                ? '位置情報を取得中...'
                : isLoadingStores
                  ? 'スーパー候補を検索中...'
                  : '近くのスーパーを探す'}
            </Button>
            {storeError && (
              <p className="text-sm" style={{ color: '#D14343' }}>
                {storeError}
              </p>
            )}
            {isLoadingStores && (
              <p className="text-sm" style={{ color: '#666' }}>
                Googleマップのデータから候補を取得しています...
              </p>
            )}
            {nearbyStores &&
              nearbyStores.length === 0 &&
              !isLoadingStores &&
              !storeError && (
              <p className="text-sm" style={{ color: '#666' }}>
                現在地周辺でスーパー情報が見つかりませんでした。
              </p>
            )}
            {nearbyStores && nearbyStores.length > 0 && (
              <div className="space-y-4 pt-2">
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
                      className="p-3 rounded-xl border"
                      style={{ borderColor: '#F0F0F0', backgroundColor: '#FFFDF9' }}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="space-y-1">
                          <p className="font-semibold" style={{ color: '#2C2C2C' }}>
                            {store.name}
                          </p>
                          {store.address && (
                            <p className="text-sm" style={{ color: '#666' }}>
                              {store.address}
                            </p>
                          )}
                          <div className="flex flex-wrap gap-3 text-xs" style={{ color: '#8A8A8A' }}>
                            {store.rating !== null && (
                              <span>
                                ★ {store.rating.toFixed(1)}（{store.userRatingsTotal ?? 0}件）
                              </span>
                            )}
                            {store.openNow !== null && (
                              <span>{store.openNow ? '営業中' : '営業時間外'}</span>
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
                              地図で開く
                            </a>
                          </Button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="rounded-2xl overflow-hidden" style={{ backgroundColor: '#FFF' }}>
            <div className="px-6 py-5 border-b" style={{ borderColor: '#F0F0F0' }}>
              <h3 className="text-xl font-bold" style={{ color: '#2C2C2C' }}>作り方</h3>
            </div>
            <div className="px-6 py-5">
              <ol className="space-y-5">
                {instructionSteps.map((step: string, index: number) => (
                  <li key={step} className="flex gap-4">
                    <div className="flex-shrink-0 w-7 h-7 rounded-full flex items-center justify-center font-bold text-sm" style={{ backgroundColor: '#F5EFE6', color: '#E87722' }}>
                      {index + 1}
                    </div>
                    <div className="flex-1 space-y-2">
                      <p className="text-base leading-relaxed" style={{ color: '#2C2C2C' }}>{step}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>

          <div className="flex justify-center pt-4">
            <Button
              size="lg"
              asChild
              className="rounded-xl"
              style={{ backgroundColor: '#E87722', color: 'white' }}
            >
              <Link href="/">別の食材を探す</Link>
            </Button>
          </div>
        </div>
      </main>
    </div>
  )
}
