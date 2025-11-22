'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Image from 'next/image'
import { MapPin } from 'lucide-react'
import { ImageUpload } from '@/components/image-upload'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import toast, { Toaster } from 'react-hot-toast'

export default function Home() {
  const [isLoading, setIsLoading] = useState(false)
  const [isLocating, setIsLocating] = useState(false)
  const [location, setLocation] = useState<{ latitude: number; longitude: number } | null>(null)
  const [locationSource, setLocationSource] = useState<'auto' | 'manual' | null>(null)
  const [manualLat, setManualLat] = useState('')
  const [manualLng, setManualLng] = useState('')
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

      toast.success(`${displayName}を識別しました！`)

      const recipes = data?.recipes ?? []
      if (recipes.length === 0) {
        toast.error('この食材に対応するレシピは見つかりませんでした')
      }

      const searchParams = new URLSearchParams()
      if (matchedIngredient) {
        searchParams.set('ingredient', matchedIngredient)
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

  const handleUseLocation = () => {
    if (!navigator.geolocation) {
      toast.error('このブラウザでは位置情報を取得できません')
      return
    }
    setIsLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocation({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        })
        setLocationSource('auto')
        toast.success('現在地をヒントとして利用します')
        setIsLocating(false)
      },
      () => {
        toast.error('位置情報の取得に失敗しました')
        setIsLocating(false)
      }
    )
  }

  const applyManualLocation = () => {
    const lat = parseFloat(manualLat)
    const lng = parseFloat(manualLng)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      toast.error('緯度・経度は数値で入力してください')
      return
    }
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      toast.error('緯度は-90〜90、経度は-180〜180の範囲で入力してください')
      return
    }
    setLocation({ latitude: lat, longitude: lng })
    setLocationSource('manual')
    toast.success('手動で位置情報を設定しました')
  }

  const clearLocation = () => {
    setLocation(null)
    setLocationSource(null)
    setManualLat('')
    setManualLng('')
    toast.success('位置情報を使用しません')
  }

  return (
    <div className="min-h-screen" style={{ backgroundColor: '#FBF8F3' }}>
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

          <div className="rounded-xl border bg-white/80 p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <MapPin className="h-5 w-5 text-orange-600" />
                <div>
                  <p className="text-sm text-muted-foreground">位置情報の利用</p>
                  <p className="text-sm font-semibold">
                    {location
                      ? `緯度 ${location.latitude.toFixed(4)}, 経度 ${location.longitude.toFixed(
                          4
                        )}（${locationSource === 'manual' ? '手動' : '現在地'}）`
                      : '未設定'}
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleUseLocation}
                  disabled={isLocating}
                  className="inline-flex items-center gap-2 text-sm"
                  style={{ color: '#666' }}
                >
                  <MapPin className="h-4 w-4" />
                  {isLocating ? '取得中…' : '現在地を取得'}
                </Button>
                {location && (
                  <Button variant="outline" size="sm" onClick={clearLocation}>
                    使わない
                  </Button>
                )}
              </div>
            </div>

            <div className="grid gap-2 md:grid-cols-3">
              <Input
                placeholder="緯度 (例: 3.1390)"
                value={manualLat}
                onChange={(e) => setManualLat(e.target.value)}
              />
              <Input
                placeholder="経度 (例: 101.6869)"
                value={manualLng}
                onChange={(e) => setManualLng(e.target.value)}
              />
              <Button variant="outline" onClick={applyManualLocation}>
                手動で設定
              </Button>
            </div>

            <p className="text-xs text-muted-foreground">
              旅行先で取得した位置情報が残っている場合は、手動で場所を上書きするか「使わない」を選んでください。位置情報は食材判定のヒントとしてのみ利用されます。
            </p>
          </div>
        </div>
      </main>
    </div>
  )
}
