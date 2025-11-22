'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Image from 'next/image'
import Link from 'next/link'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ArrowLeft, Loader2, Users } from 'lucide-react'
import toast, { Toaster } from 'react-hot-toast'
import type { RecipeWithIngredients } from '@/lib/types'

type RecipeDetail = RecipeWithIngredients

export default function RecipeDetailPage() {
  const params = useParams()
  const router = useRouter()
  const [recipe, setRecipe] = useState<RecipeDetail | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [selectedServings, setSelectedServings] = useState(1)

  useEffect(() => {
    const fetchRecipe = async () => {
      try {
        const response = await fetch(`/api/recipes/${params.id}`)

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

    if (params.id) {
      fetchRecipe()
    }
  }, [params.id, router])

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

  const baseServings = recipe.baseServings || 1
  const adjustedServings = selectedServings

  const adjustAmount = (amount?: number | null, unit?: string | null) => {
    if (amount == null) {
      return unit ? unit : '適量'
    }

    const scaled = (amount * selectedServings) / baseServings
    const value = Number.isInteger(scaled) ? scaled : Number(scaled.toFixed(2))
    return `${value}${unit ?? ''}`
  }

  const instructionSteps = recipe.instructions
    .split('\n')
    .map((step) => step.trim())
    .filter(Boolean)

  return (
    <div className="min-h-screen bg-white">
      <Toaster position="top-center" />

      <header className="border-b bg-white sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-6 py-4">
          <Link href="/" className="flex items-center gap-2">
            <Image
              src="/logo-icon-only.png"
              alt="Locipe"
              width={36}
              height={36}
            />
            <h1 className="text-2xl font-bold" style={{ color: '#E87722' }}>
              Locipe
            </h1>
          </Link>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-10">
        <div className="space-y-8">
          <Button variant="ghost" size="sm" asChild>
            <Link href="/recipes">
              <ArrowLeft className="h-4 w-4 mr-2" />
              レシピ一覧に戻る
            </Link>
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

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>材料</CardTitle>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="gap-1">
                    <Users className="h-3 w-3" />
                    {adjustedServings}人前
                  </Badge>
                  <div className="flex gap-1">
                    {[1, 2, 3].map((multiplier) => (
                      <Button
                        key={multiplier}
                        variant={selectedServings === multiplier ? 'default' : 'outline'}
                        size="sm"
                        onClick={() => setSelectedServings(multiplier)}
                      >
                        {multiplier}
                      </Button>
                    ))}
                  </div>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <ul className="space-y-3">
                {recipe.recipeIngredients.map((item, index) => (
                  <li key={index} className="flex justify-between items-start border-b pb-2 last:border-0">
                    <span className="font-medium capitalize">
                      {item.ingredient.name}
                      {item.note && (
                        <span className="text-sm text-muted-foreground ml-2">
                          ({item.note})
                        </span>
                      )}
                    </span>
                    <span className="text-muted-foreground">
                      {adjustAmount(item.amount, item.unit)}
                    </span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>作り方</CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="space-y-6">
                {instructionSteps.map((step, index) => (
                  <li key={step} className="flex gap-4">
                    <div className="flex-shrink-0 w-8 h-8 bg-orange-100 text-orange-600 rounded-full flex items-center justify-center font-bold">
                      {index + 1}
                    </div>
                    <div className="flex-1 space-y-2">
                      <p className="text-base leading-relaxed">{step}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>

          <div className="flex justify-center">
            <Button size="lg" asChild>
              <Link href="/">別の食材を探す</Link>
            </Button>
          </div>
        </div>
      </main>
    </div>
  )
}
