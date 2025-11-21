'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Image from 'next/image'
import Link from 'next/link'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ArrowLeft, Loader2, Clock, Users } from 'lucide-react'
import toast, { Toaster } from 'react-hot-toast'

interface RecipeDetail {
  id: string
  name: string
  nameJa: string
  description: string | null
  imageUrl: string | null
  servings: number
  cookTime: number | null
  ingredients: {
    amount: string
    notes: string | null
    ingredient: {
      names: string[]
    }
  }[]
  steps: {
    stepNumber: number
    description: string
    imageUrl: string | null
  }[]
}

export default function RecipeDetailPage() {
  const params = useParams()
  const router = useRouter()
  const [recipe, setRecipe] = useState<RecipeDetail | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [servingMultiplier, setServingMultiplier] = useState(1)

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

  const adjustedServings = recipe.servings * servingMultiplier

  // 分量を調整する簡単な関数（数値部分を倍にする）
  const adjustAmount = (amount: string): string => {
    if (servingMultiplier === 1) return amount

    const match = amount.match(/^([\d.]+)(.*)/)
    if (match) {
      const number = parseFloat(match[1])
      const unit = match[2]
      return `${number * servingMultiplier}${unit}`
    }
    return amount
  }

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
        <div className="max-w-4xl mx-auto space-y-8">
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
                alt={recipe.nameJa}
                fill
                className="object-cover"
              />
            </div>
          )}

          <div className="space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-4xl font-bold mb-2">{recipe.nameJa}</h1>
                <p className="text-lg text-muted-foreground">{recipe.name}</p>
              </div>
              <div className="flex gap-2">
                {recipe.cookTime && (
                  <Badge variant="secondary" className="text-base py-2 px-3">
                    <Clock className="h-4 w-4 mr-1" />
                    {recipe.cookTime}分
                  </Badge>
                )}
              </div>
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
                        variant={servingMultiplier === multiplier ? 'default' : 'outline'}
                        size="sm"
                        onClick={() => setServingMultiplier(multiplier)}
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
                {recipe.ingredients.map((item, index) => (
                  <li key={index} className="flex justify-between items-start border-b pb-2 last:border-0">
                    <span className="font-medium capitalize">
                      {item.ingredient.names[0]}
                      {item.notes && (
                        <span className="text-sm text-muted-foreground ml-2">
                          ({item.notes})
                        </span>
                      )}
                    </span>
                    <span className="text-muted-foreground">
                      {adjustAmount(item.amount)}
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
                {recipe.steps.map((step) => (
                  <li key={step.stepNumber} className="flex gap-4">
                    <div className="flex-shrink-0 w-8 h-8 bg-orange-100 text-orange-600 rounded-full flex items-center justify-center font-bold">
                      {step.stepNumber}
                    </div>
                    <div className="flex-1 space-y-2">
                      <p className="text-base leading-relaxed">{step.description}</p>
                      {step.imageUrl && (
                        <div className="relative w-full h-48 rounded-lg overflow-hidden bg-gray-100">
                          <Image
                            src={step.imageUrl}
                            alt={`手順${step.stepNumber}`}
                            fill
                            className="object-cover"
                          />
                        </div>
                      )}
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
