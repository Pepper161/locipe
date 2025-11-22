'use client'

import { useEffect, useState, Suspense } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import Image from 'next/image'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { ArrowLeft, Loader2 } from 'lucide-react'
import toast, { Toaster } from 'react-hot-toast'

interface RecipeSummary {
  id: number
  name: string
  description: string | null
  imageUrl: string | null
  baseServings: number
  spiceLevel: number
  region: string | null
  recipeIngredients: {
    ingredient: {
      name: string
      aliases: string[]
    }
  }[]
}

function RecipesContent() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const ingredient = searchParams.get('ingredient')

  const [recipes, setRecipes] = useState<RecipeSummary[]>([])
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    if (!ingredient) {
      router.push('/')
      return
    }

    const fetchRecipes = async () => {
      try {
        const response = await fetch(
          `/api/recipes/search?ingredient=${encodeURIComponent(ingredient)}`
        )

        if (!response.ok) {
          throw new Error('レシピの取得に失敗しました')
        }

        const data = await response.json()
        setRecipes(data.recipes || [])

        if (!data.recipes || data.recipes.length === 0) {
          toast.error('この食材を使ったレシピが見つかりませんでした')
        }
      } catch (error) {
        console.error('Error:', error)
        toast.error('エラーが発生しました')
      } finally {
        setIsLoading(false)
      }
    }

    fetchRecipes()
  }, [ingredient, router])

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-orange-600" />
      </div>
    )
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center gap-4">
        <Link href="/" className="text-gray-600 hover:text-gray-900 transition-colors">
          <ArrowLeft className="h-6 w-6" />
        </Link>
        <div>
          <h2 className="text-3xl font-bold text-gray-900">
            <span className="capitalize">{ingredient}</span>を使ったレシピ
          </h2>
          <p className="text-gray-600 mt-1">
            {recipes.length}件のレシピが見つかりました
          </p>
        </div>
      </div>

      {recipes.length === 0 ? (
        <div className="border rounded-lg p-12 text-center bg-white">
          <p className="text-lg text-gray-600 mb-6">
            この食材を使ったレシピはまだ登録されていません
          </p>
          <Button asChild className="h-12 px-8 rounded-lg" style={{ backgroundColor: '#E87722', color: 'white' }}>
            <Link href="/">別の食材を探す</Link>
          </Button>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {recipes.map((recipe) => (
            <Link key={recipe.id} href={`/recipes/${recipe.id}`}>
              <div className="border rounded-lg overflow-hidden hover:shadow-md transition-shadow bg-white">
                {recipe.imageUrl && (
                  <div className="relative w-full h-48 bg-gray-100">
                    <Image
                      src={recipe.imageUrl}
                      alt={recipe.name}
                      fill
                      className="object-cover"
                    />
                  </div>
                )}
                <div className="p-4">
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <h3 className="font-bold text-lg text-gray-900">{recipe.name}</h3>
                    <span className="text-sm text-gray-500 shrink-0">
                      辛さ 🌶 {recipe.spiceLevel}
                    </span>
                  </div>
                  {recipe.description && (
                    <p className="text-sm text-gray-600 line-clamp-2 mb-3">
                      {recipe.description}
                    </p>
                  )}
                  <div className="flex items-center gap-2 text-sm text-gray-500">
                    <span>{recipe.baseServings}人前</span>
                    <span>•</span>
                    <span>{recipe.recipeIngredients.length}種類の材料</span>
                    {recipe.region && (
                      <>
                        <span>•</span>
                        <span>{recipe.region}の料理</span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

export default function RecipesPage() {
  return (
    <div className="min-h-screen" style={{ backgroundColor: '#FBF8F3' }}>
      <Toaster position="top-center" />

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

      <main className="max-w-6xl mx-auto px-6 py-10">
        <Suspense
          fallback={
            <div className="flex items-center justify-center min-h-[400px]">
              <Loader2 className="h-8 w-8 animate-spin" style={{ color: '#E87722' }} />
            </div>
          }
        >
          <RecipesContent />
        </Suspense>
      </main>
    </div>
  )
}
