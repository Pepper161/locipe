'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Image from 'next/image'
import { ImageUpload } from '@/components/image-upload'
import toast, { Toaster } from 'react-hot-toast'

export default function Home() {
  const [isLoading, setIsLoading] = useState(false)
  const router = useRouter()

  const handleImageSelect = async (file: File, hints?: string) => {
    setIsLoading(true)

    try {
      const formData = new FormData()
      formData.append('image', file)
      if (hints) {
        formData.append('hints', hints)
      }

      const response = await fetch('/api/identify-ingredient', {
        method: 'POST',
        body: formData,
      })

      if (!response.ok) {
        throw new Error('食材の識別に失敗しました')
      }

      const data = await response.json()

      toast.success(`${data.ingredientNameJa}を識別しました！`)

      // レシピ提案ページに遷移
      router.push(`/recipes?ingredient=${encodeURIComponent(data.ingredientName)}`)
    } catch (error) {
      console.error('Error:', error)
      toast.error('エラーが発生しました。もう一度お試しください。')
    } finally {
      setIsLoading(false)
    }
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
