'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Image from 'next/image'
import { MapPin } from 'lucide-react'
import { ImageUpload } from '@/components/image-upload'
import { Button } from '@/components/ui/button'
import { ClientErrorNotice } from '@/components/client-error-notice'
import toast, { Toaster } from 'react-hot-toast'

export default function Home() {
  const [isLoading, setIsLoading] = useState(false)
  const [isLocating, setIsLocating] = useState(false)
  const [location, setLocation] = useState<{ latitude: number; longitude: number } | null>(null)
  const [locationLabel, setLocationLabel] = useState<string | null>(null)
  const [isResolvingLocationLabel, setIsResolvingLocationLabel] = useState(false)
  const router = useRouter()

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

      const response = await fetch('/api/identify-ingredient', {
        method: 'POST',
        body: formData,
      })

      if (!response.ok) {
        throw new Error('食材の識別に失敗しました')
      }

      const data = await response.json()

      const matchedIngredient =
        data?.ingredient?.name ??
        data?.ingredientName ??
        data?.gemini?.ingredientName ??
        data?.gemini?.alternatives?.[0]

      if (!matchedIngredient) {
        toast.error('食材の識別結果を読み取れませんでした')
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

      toast.success(`${displayName}を識別しました！`)

      const recipes = data?.recipes ?? []
      if (recipes.length === 0) {
        toast.error('この食材に対応するレシピは見つかりませんでした')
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

      router.push(
        searchParams.toString()
          ? `/results?${searchParams.toString()}`
          : '/results'
      )
    } catch (error) {
      console.error('Error:', error)
      toast.error('エラーが発生しました。もう一度お試しください。')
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
        throw new Error('地名の取得に失敗しました')
      }
      const data = await response.json()
      setLocationLabel(data?.displayName ?? null)
    } catch (error) {
      console.error('reverse geocode error', error)
      setLocationLabel(null)
      toast.error('周辺の地名を取得できませんでした')
    } finally {
      setIsResolvingLocationLabel(false)
    }
  }

  const handleUseLocation = () => {
    if (!navigator.geolocation) {
      toast.error('このブラウザでは位置情報を取得できません')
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
        toast.success('現在地をヒントとして利用します')
        setIsLocating(false)
      },
      () => {
        toast.error('位置情報の取得に失敗しました')
        setIsLocating(false)
      }
    )
  }

  return (
    <div className="min-h-screen" style={{ backgroundColor: '#FBF8F3' }}>
      <ClientErrorNotice />
      <Toaster position="top-center" />

      <header className="sticky top-0 z-10 backdrop-blur-sm" style={{ backgroundColor: '#FBF8F3E6' }}>
        <div className="container mx-auto px-6 py-4">
          <div className="flex items-center justify-center gap-3">
            <Image
              src="/logo-icon-only.png"
              alt="Locipe"
              width={36}
              height={36}
              className="rounded-lg"
            />
            <h1 className="text-2xl font-bold" style={{ color: '#E87722' }}>Locipe</h1>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-6 py-10">
        <div className="max-w-2xl mx-auto space-y-8">
          <div className="text-center space-y-4">
            <h2 className="text-3xl md:text-4xl font-bold" style={{ color: '#2C2C2C' }}>
              見慣れない食材から
              <br />
              <span style={{ color: '#E87722' }}>ローカルレシピ</span>を発見
            </h2>
            <p className="text-base md:text-lg" style={{ color: '#666' }}>
              食材の写真を撮るだけで、その土地の伝統的な料理レシピを提案します
            </p>
          </div>

          <ImageUpload onImageSelect={handleImageSelect} isLoading={isLoading} />

          <div className="text-center space-y-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleUseLocation}
              disabled={isLocating}
              className="inline-flex items-center gap-2 text-sm"
              style={{ color: '#666' }}
            >
              <MapPin className="h-4 w-4" />
              {isLocating ? '位置情報を取得中...' : '現在地をヒントに使う'}
            </Button>
            {location && (
              <div className="text-xs text-pretty space-y-1" style={{ color: '#999' }}>
                <p>
                  📍 位置情報を利用します（緯度: {location.latitude.toFixed(4)} / 経度: {location.longitude.toFixed(4)}）
                </p>
                {isResolvingLocationLabel && <p>周辺の地名を確認しています...</p>}
                {!isResolvingLocationLabel && locationLabel && (
                  <p>推定エリア: {locationLabel}</p>
                )}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}
