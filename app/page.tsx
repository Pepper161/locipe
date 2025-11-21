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
    <div className="min-h-screen bg-white">
      <Toaster position="top-center" />

      <header className="bg-white border-b sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-6 py-4">
          <div className="flex items-center gap-2">
            <Image
              src="/logo-icon-only.png"
              alt="Locipe"
              width={36}
              height={36}
            />
            <h1 className="text-2xl font-bold" style={{ color: '#E87722' }}>
              Locipe
            </h1>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-12">
        <div className="space-y-10">
          <div className="text-center space-y-3">
            <h2 className="text-3xl md:text-4xl font-bold text-gray-900">
              食材の写真から、ローカルレシピを発見
            </h2>
            <p className="text-base text-gray-600 max-w-2xl mx-auto">
              見慣れない食材でも大丈夫。写真を撮るだけで、その土地の伝統的な料理レシピを提案します
            </p>
          </div>

          <div className="bg-white border rounded-lg p-10 md:p-14">
            <ImageUpload onImageSelect={handleImageSelect} isLoading={isLoading} />
          </div>

          <div className="border-t pt-10">
            <h3 className="text-xl font-bold text-gray-900 mb-6">使い方</h3>
            <div className="space-y-6">
              <div className="flex items-start gap-4">
                <div className="flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center" style={{ backgroundColor: '#E87722' }}>
                  <span className="text-white font-bold">1</span>
                </div>
                <div>
                  <h4 className="font-bold text-lg text-gray-900 mb-1">写真をアップロード</h4>
                  <p className="text-gray-600">見慣れない食材の写真を撮影またはアップロード</p>
                </div>
              </div>

              <div className="flex items-start gap-4">
                <div className="flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center" style={{ backgroundColor: '#E87722' }}>
                  <span className="text-white font-bold">2</span>
                </div>
                <div>
                  <h4 className="font-bold text-lg text-gray-900 mb-1">AIが食材を識別</h4>
                  <p className="text-gray-600">食材を自動的に特定。必要に応じて補足情報を追加できます</p>
                  <div className="mt-2 text-sm text-gray-500">
                    <span className="font-medium">補足情報の例：</span>
                    「赤くて丸い果物」「細長くて緑色の野菜」「茶色くて硬い殻」
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-4">
                <div className="flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center" style={{ backgroundColor: '#E87722' }}>
                  <span className="text-white font-bold">3</span>
                </div>
                <div>
                  <h4 className="font-bold text-lg text-gray-900 mb-1">レシピを提案</h4>
                  <p className="text-gray-600">その食材を使ったローカル料理のレシピを表示</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
