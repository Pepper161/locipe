'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Image from 'next/image'
import { MapPin } from 'lucide-react'
import { ImageUpload } from '@/components/image-upload'
import { Button } from '@/components/ui/button'
import toast, { Toaster } from 'react-hot-toast'

export default function Home() {
  const [isLoading, setIsLoading] = useState(false)
  const [isLocating, setIsLocating] = useState(false)
  const [location, setLocation] = useState<{ latitude: number; longitude: number } | null>(null)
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

      const matchResponse = await fetch('/api/ingredients', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          gemini: data,
          ingredientName: matchedIngredient,
          manualInput: hints,
          alternatives:
            data?.alternatives ??
            data?.gemini?.alternatives ??
            (matchedIngredient ? [matchedIngredient] : []),
          ingredient: data?.ingredient,
        }),
      })

      if (!matchResponse.ok) {
        throw new Error('レシピ候補の取得に失敗しました')
      }

      const ingredientMatch = await matchResponse.json()

      const resolvedName =
        ingredientMatch?.ingredient?.name ??
        data?.ingredient?.name ??
        matchedIngredient

      const displayName =
        ingredientMatch?.ingredient?.name ??
        data?.ingredient?.name ??
        data?.gemini?.ingredientNameJa ??
        matchedIngredient

      toast.success(`${displayName}を識別しました！`)

      if (ingredientMatch?.hitCount === 0) {
        toast.error('この食材に対応するレシピは見つかりませんでした')
      }

      const searchParams = new URLSearchParams()
      if (resolvedName) {
        searchParams.set('ingredient', resolvedName)
      }
      const candidates: string[] = ingredientMatch?.candidates ?? []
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
    <div className="min-h-screen bg-gradient-to-b from-orange-50 to-white">
      <Toaster position="top-center" />

      <header className="border-b bg-white/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center gap-3">
            <Image
              src="/logo-icon-only.png"
              alt="Locipe"
              width={40}
              height={40}
              className="rounded-lg"
            />
            <h1 className="text-2xl font-bold text-orange-600">Locipe</h1>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-12">
        <div className="max-w-4xl mx-auto space-y-8">
          <div className="text-center space-y-4">
            <h2 className="text-4xl font-bold tracking-tight">
              見慣れない食材から
              <br />
              <span className="text-orange-600">ローカルレシピ</span>を発見
            </h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              食材の写真を撮るだけで、その土地の伝統的な料理レシピを提案します
            </p>
          </div>

          <ImageUpload onImageSelect={handleImageSelect} isLoading={isLoading} />

          <div className="text-center space-y-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleUseLocation}
              disabled={isLocating}
              className="inline-flex items-center gap-2"
            >
              <MapPin className="h-4 w-4" />
              {isLocating ? '位置情報を取得中...' : '現在地をヒントに使う'}
            </Button>
            <p className="text-sm text-muted-foreground">
              {location
                ? `緯度${location.latitude.toFixed(3)} / 経度${location.longitude.toFixed(
                    3
                  )} をGeminiのヒントに利用します`
                : '位置情報は任意です。Geminiが判定に迷った際のヒントとして利用されます。'}
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6 pt-8">
            <div className="text-center space-y-2">
              <div className="w-12 h-12 bg-orange-100 rounded-full flex items-center justify-center mx-auto text-2xl">
                📸
              </div>
              <h3 className="font-semibold">1. 写真を撮る</h3>
              <p className="text-sm text-muted-foreground">
                見慣れない食材の写真をアップロード
              </p>
            </div>
            <div className="text-center space-y-2">
              <div className="w-12 h-12 bg-orange-100 rounded-full flex items-center justify-center mx-auto text-2xl">
                🤖
              </div>
              <h3 className="font-semibold">2. AI識別</h3>
              <p className="text-sm text-muted-foreground">
                AIが食材を自動的に特定
              </p>
            </div>
            <div className="text-center space-y-2">
              <div className="w-12 h-12 bg-orange-100 rounded-full flex items-center justify-center mx-auto text-2xl">
                🍳
              </div>
              <h3 className="font-semibold">3. レシピ提案</h3>
              <p className="text-sm text-muted-foreground">
                その食材を使ったローカル料理を提案
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
