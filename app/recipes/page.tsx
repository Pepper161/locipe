'use client'

import { useEffect, useState, Suspense } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import Image from 'next/image'
import Link from 'next/link'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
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
        <Button variant="ghost" size="icon" asChild>
          <Link href="/">
            <ArrowLeft className="h-5 w-5" />
          </Link>
        </Button>
        <div>
          <h2 className="text-3xl font-bold">
            <span className="capitalize">{ingredient}</span>を使ったレシピ
          </h2>
          <p className="text-muted-foreground">
            {recipes.length}件のレシピが見つかりました
          </p>
        </div>
      </div>

      {recipes.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-lg text-muted-foreground">
              この食材を使ったレシピはまだ登録されていません
            </p>
            <Button asChild className="mt-4">
              <Link href="/">別の食材を探す</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid md:grid-cols-2 gap-6">
          {recipes.map((recipe) => (
            <Link key={recipe.id} href={`/recipes/${recipe.id}`}>
              <Card className="h-full hover:shadow-lg transition-shadow cursor-pointer">
                {recipe.imageUrl && (
                  <div className="relative w-full h-48 bg-gray-100">
                    <Image
                      src={recipe.imageUrl}
                      alt={recipe.name}
                      fill
                      className="object-cover rounded-t-lg"
                    />
                  </div>
                )}
                <CardHeader>
                  <CardTitle className="flex items-start justify-between gap-2">
                    <span>{recipe.name}</span>
                    <Badge variant="secondary" className="shrink-0">
                      辛さ 🌶 {recipe.spiceLevel}
                    </Badge>
                  </CardTitle>
                  {recipe.description && (
                    <p className="text-sm text-muted-foreground line-clamp-2">
                      {recipe.description}
                    </p>
                  )}
                </CardHeader>
                <CardContent>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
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
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

export default function RecipesPage() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-orange-50 to-white">
      <Toaster position="top-center" />

      <header className="border-b bg-white/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="container mx-auto px-4 py-4">
          <Link href="/" className="flex items-center gap-3">
            <Image
              src="/logo-icon-only.png"
              alt="Locipe"
              width={40}
              height={40}
              className="rounded-lg"
            />
            <h1 className="text-2xl font-bold text-orange-600">Locipe</h1>
          </Link>
        </div>
      </header>

      <main className="container mx-auto px-4 py-12">
        <div className="max-w-5xl mx-auto">
          <Suspense
            fallback={
              <div className="flex items-center justify-center min-h-[400px]">
                <Loader2 className="h-8 w-8 animate-spin text-orange-600" />
              </div>
            }
          >
            <RecipesContent />
          </Suspense>
        </div>
      </main>
    </div>
  )
}
