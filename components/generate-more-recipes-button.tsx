'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import toast from 'react-hot-toast'
import { Button } from '@/components/ui/button'
import type { LocalizedRecipe, SupportedLocale } from '@/lib/types'

type Props = {
  ingredientName: string
  hints?: string | null
  excludeRecipeIds?: number[]
  locale: SupportedLocale
  onGenerated?: (recipe: LocalizedRecipe) => void
}

export function GenerateMoreRecipesButton({
  ingredientName,
  hints,
  excludeRecipeIds,
  locale,
  onGenerated,
}: Props) {
  const t = useTranslations('results')
  const router = useRouter()
  const [isLoading, setIsLoading] = useState(false)

  type GeneratePayload = {
    recipeId?: number | null
    error?: { message?: string; requestId?: string }
  } | null

  const handleClick = async () => {
    if (!ingredientName) {
      toast.error(t('generateMoreMissing'))
      return
    }
    if (isLoading) return
    setIsLoading(true)
    try {
      const response = await fetch('/api/recipes/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ingredientName,
          hints,
          excludeRecipeIds,
          allowOverLimit: true,
        }),
      })
      let payload: GeneratePayload = null
      try {
        payload = (await response.json()) as GeneratePayload
      } catch {
        payload = null
      }
      if (!response.ok) {
        const message = payload?.error?.message ?? t('generateMoreError')
        const requestId = payload?.error?.requestId
        toast.error(requestId ? `${message} (ID: ${requestId})` : message)
        return
      }
      toast.success(t('generateMoreSuccess'))
      if (payload?.recipeId && onGenerated) {
        const detail = await fetch(
          `/api/recipes/${payload.recipeId}?locale=${encodeURIComponent(locale)}`
        )
        if (detail.ok) {
          const data = await detail.json()
          if (data?.recipe) {
            onGenerated(data.recipe as LocalizedRecipe)
            return
          }
        }
      }
      router.refresh()
    } catch (error) {
      console.error('generate more recipes failed', error)
      toast.error(t('generateMoreError'))
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Button
      type="button"
      onClick={handleClick}
      disabled={isLoading}
      className="rounded-xl"
      style={{ backgroundColor: '#E87722', color: 'white' }}
    >
      {isLoading ? t('generateMoreLoading') : t('generateMore')}
    </Button>
  )
}
