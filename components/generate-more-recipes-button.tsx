'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import toast from 'react-hot-toast'
import { Button } from '@/components/ui/button'

type Props = {
  ingredientName: string
  hints?: string | null
  excludeRecipeIds?: number[]
}

export function GenerateMoreRecipesButton({
  ingredientName,
  hints,
  excludeRecipeIds,
}: Props) {
  const t = useTranslations('results')
  const router = useRouter()
  const [isLoading, setIsLoading] = useState(false)

  type GeneratePayload = { error?: { message?: string; requestId?: string } } | null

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
