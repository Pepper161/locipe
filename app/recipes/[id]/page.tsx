'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Image from 'next/image'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ArrowLeft, Loader2, Users, Plus, Minus } from 'lucide-react'
import toast, { Toaster } from 'react-hot-toast'
import type { RecipeWithIngredients } from '@/lib/types'
import { IngredientDetailDialog } from '@/components/ingredient-detail-dialog'

type RecipeDetail = RecipeWithIngredients
type Review = {
  id: number
  author: string
  body: string
  rating?: number | null
  createdAt: string
}

export default function RecipeDetailPage() {
  const params = useParams()
  const router = useRouter()
  const [recipe, setRecipe] = useState<RecipeDetail | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [servingMultiplier, setServingMultiplier] = useState(1)
  const [selectedIngredient, setSelectedIngredient] =
    useState<RecipeDetail['recipeIngredients'][number]['ingredient'] | null>(null)
  const [isIngredientDialogOpen, setIsIngredientDialogOpen] = useState(false)
  const [reviews, setReviews] = useState<Review[]>([])
  const [isLoadingReviews, setIsLoadingReviews] = useState(true)
  const [isSubmittingReview, setIsSubmittingReview] = useState(false)
  const [reviewAuthor, setReviewAuthor] = useState('')
  const [reviewBody, setReviewBody] = useState('')
  const [reviewRating, setReviewRating] = useState<number | ''>('')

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

  useEffect(() => {
    const fetchReviews = async () => {
      if (!params.id) return
      setIsLoadingReviews(true)
      try {
        const response = await fetch(`/api/recipes/${params.id}/reviews`)
        if (!response.ok) {
          throw new Error('レビューの取得に失敗しました')
        }
        const data = await response.json()
        setReviews(data.reviews ?? [])
      } catch (error) {
        console.error('Error:', error)
        toast.error('レビューの取得に失敗しました')
      } finally {
        setIsLoadingReviews(false)
      }
    }

    fetchReviews()
  }, [params.id])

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
    .map((step) => step.trim())
    .filter(Boolean)

  const handleIngredientClick = (
    ingredient: RecipeDetail['recipeIngredients'][number]['ingredient']
  ) => {
    setSelectedIngredient(ingredient)
    setIsIngredientDialogOpen(true)
  }

  const handleCloseIngredientDialog = () => {
    setIsIngredientDialogOpen(false)
    setSelectedIngredient(null)
  }

  const handleSubmitReview = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!recipe) return

    const body = reviewBody.trim()
    const author = reviewAuthor.trim()

    if (!body) {
      toast.error('コメントを入力してください')
      return
    }

    if (body.length > 500) {
      toast.error('コメントは500文字以内で入力してください')
      return
    }

    setIsSubmittingReview(true)
    try {
      const response = await fetch(`/api/recipes/${recipe.id}/reviews`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          author: author || undefined,
          body,
          rating: reviewRating === '' ? undefined : reviewRating,
        }),
      })

      if (!response.ok) {
        const payload = await response.json().catch(() => ({}))
        throw new Error(payload.error || 'レビューの投稿に失敗しました')
      }

      const data = await response.json()
      const newReview: Review = data.review
      setReviews((prev) => [newReview, ...prev])
      setReviewBody('')
      setReviewAuthor('')
      setReviewRating('')
      toast.success('レビューを投稿しました')
    } catch (error) {
      console.error('Error:', error)
      toast.error(
        error instanceof Error ? error.message : 'レビューの投稿に失敗しました'
      )
    } finally {
      setIsSubmittingReview(false)
    }
  }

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
                {recipe.recipeIngredients.map((item, index) => (
                  <li
                    key={index}
                    className="flex justify-between items-start py-2 border-b last:border-0"
                    style={{ borderColor: '#F0F0F0' }}
                  >
                    <button
                      type="button"
                      onClick={() => handleIngredientClick(item.ingredient)}
                      className="text-left font-medium capitalize hover:text-orange-600 transition-colors"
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

          <div className="rounded-2xl overflow-hidden" style={{ backgroundColor: '#FFF' }}>
            <div className="px-6 py-5 border-b" style={{ borderColor: '#F0F0F0' }}>
              <h3 className="text-xl font-bold" style={{ color: '#2C2C2C' }}>作り方</h3>
            </div>
            <div className="px-6 py-5">
              <ol className="space-y-5">
                {instructionSteps.map((step, index) => (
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

          <div className="rounded-2xl overflow-hidden space-y-0" style={{ backgroundColor: '#FFF' }}>
            <div className="px-6 py-5 border-b" style={{ borderColor: '#F0F0F0' }}>
              <h3 className="text-xl font-bold" style={{ color: '#2C2C2C' }}>みんなのコメント</h3>
            </div>
            <div className="px-6 py-5 space-y-6">
              <form className="space-y-4" onSubmit={handleSubmitReview}>
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="space-y-2">
                    <label className="text-sm font-semibold" style={{ color: '#2C2C2C' }}>
                      ニックネーム（任意）
                    </label>
                    <input
                      type="text"
                      value={reviewAuthor}
                      onChange={(e) => setReviewAuthor(e.target.value)}
                      placeholder="例：料理好き太郎"
                      className="w-full rounded-xl border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-300"
                      style={{ borderColor: '#E5E7EB' }}
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-semibold" style={{ color: '#2C2C2C' }}>
                      星評価（任意）
                    </label>
                    <select
                      value={reviewRating === '' ? '' : reviewRating}
                      onChange={(e) =>
                        setReviewRating(e.target.value ? Number(e.target.value) : '')
                      }
                      className="w-full rounded-xl border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-300"
                      style={{ borderColor: '#E5E7EB' }}
                    >
                      <option value="">未選択</option>
                      {[1, 2, 3, 4, 5].map((value) => (
                        <option key={value} value={value}>
                          {value} - {value === 5 ? '最高！' : value === 1 ? 'いまいち' : 'まあまあ'}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-semibold" style={{ color: '#2C2C2C' }}>
                    コメント
                  </label>
                  <textarea
                    value={reviewBody}
                    onChange={(e) => setReviewBody(e.target.value)}
                    placeholder="作ってみた感想やコツを共有しましょう（500文字まで）"
                    rows={4}
                    className="w-full rounded-xl border px-3 py-3 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-orange-300"
                    style={{ borderColor: '#E5E7EB' }}
                  />
                </div>
                <div className="flex justify-end">
                  <Button
                    type="submit"
                    size="lg"
                    disabled={isSubmittingReview}
                    className="rounded-xl"
                    style={{ backgroundColor: '#E87722', color: 'white' }}
                  >
                    {isSubmittingReview ? '投稿中...' : 'コメントを投稿する'}
                  </Button>
                </div>
              </form>

              <div className="space-y-4">
                {isLoadingReviews ? (
                  <div className="flex items-center gap-2 text-sm" style={{ color: '#666' }}>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    読み込み中...
                  </div>
                ) : reviews.length === 0 ? (
                  <p className="text-sm" style={{ color: '#666' }}>
                    まだコメントはありません。最初の感想を共有しましょう！
                  </p>
                ) : (
                  <ul className="space-y-4">
                    {reviews.map((review) => (
                      <li
                        key={review.id}
                        className="rounded-xl border p-4 space-y-2"
                        style={{ borderColor: '#F0F0F0', backgroundColor: '#FFF' }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="font-semibold text-sm" style={{ color: '#2C2C2C' }}>
                            {review.author || '名無し'}
                          </div>
                          <div className="text-xs" style={{ color: '#999' }}>
                            {review.createdAt
                              ? new Date(review.createdAt).toLocaleDateString('ja-JP')
                              : ''}
                          </div>
                        </div>
                        {review.rating ? (
                          <div className="text-sm" style={{ color: '#E87722' }}>
                            {'★'.repeat(review.rating).padEnd(5, '☆')}
                          </div>
                        ) : null}
                        <p className="text-sm leading-relaxed whitespace-pre-line" style={{ color: '#2C2C2C' }}>
                          {review.body}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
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

      <IngredientDetailDialog
        ingredient={selectedIngredient}
        open={isIngredientDialogOpen}
        onClose={handleCloseIngredientDialog}
      />
    </div>
  )
}
