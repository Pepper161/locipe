'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { Loader2 } from 'lucide-react'
import { useTranslations } from 'next-intl'

import { Link } from '@/i18n/navigation'
import { GenerateMoreRecipesButton } from '@/components/generate-more-recipes-button'
import type { LocalizedRecipe, SupportedLocale } from '@/lib/types'

type PollState = 'idle' | 'pending' | 'done' | 'timeout'

type ResultsRecipesClientProps = {
  initialRecipes: LocalizedRecipe[]
  ingredientId?: number | null
  generationPending?: boolean
  locale: SupportedLocale
  hasQuery: boolean
  generateIngredientName?: string | null
  userHints?: string | null
}

function renderSpiceIcons(level: number) {
  if (!Number.isFinite(level) || level <= 0) {
    return '🌿'
  }
  const capped = Math.min(level, 5)
  return '🌶'.repeat(capped)
}

function isRemoteImage(url?: string | null) {
  return !!url && /^https?:\/\//i.test(url)
}

export function ResultsRecipesClient({
  initialRecipes,
  ingredientId,
  generationPending = false,
  locale,
  hasQuery,
  generateIngredientName,
  userHints,
}: ResultsRecipesClientProps) {
  const t = useTranslations('results')
  const tCommon = useTranslations('common')
  const shouldPoll = Boolean(generationPending && ingredientId)
  const [recipes, setRecipes] = useState<LocalizedRecipe[]>(initialRecipes)
  const [pollState, setPollState] = useState<PollState>(
    shouldPoll ? 'pending' : 'idle'
  )
  const recipesRef = useRef(recipes)
  const lastFetchedLengthRef = useRef<number | null>(null)

  useEffect(() => {
    recipesRef.current = recipes
  }, [recipes])

  useEffect(() => {
    if (!shouldPoll) {
      return
    }

    let cancelled = false
    let attempts = 0
    let timer: NodeJS.Timeout | null = null
    let controller: AbortController | null = null
    lastFetchedLengthRef.current = null

    const stopPolling = (state: PollState) => {
      if (cancelled) return
      setPollState(state)
    }

    const scheduleNext = () => {
      if (cancelled) return
      if (attempts >= 5) {
        stopPolling('timeout')
        return
      }
      timer = setTimeout(runPoll, 2000)
    }

    const runPoll = async () => {
      if (cancelled) return
      attempts += 1
      controller = new AbortController()
      try {
        const response = await fetch(
          `/api/recipes?ingredientId=${ingredientId}&locale=${encodeURIComponent(
            locale
          )}`,
          { signal: controller.signal, cache: 'no-store' }
        )
        if (!response.ok) {
          scheduleNext()
          return
        }
        const payload = (await response.json()) as { recipes?: LocalizedRecipe[] }
        const nextRecipes = Array.isArray(payload?.recipes)
          ? payload.recipes
          : []
        const prevFetchedLength = lastFetchedLengthRef.current
        const fetchedIncreased =
          typeof prevFetchedLength === 'number'
            ? nextRecipes.length > prevFetchedLength
            : nextRecipes.length > 0
        lastFetchedLengthRef.current = nextRecipes.length

        if (nextRecipes.length > 0) {
          const existing = recipesRef.current
          const nextIds = new Set(nextRecipes.map((recipe) => recipe.id))
          const merged = [
            ...nextRecipes,
            ...existing.filter((recipe) => !nextIds.has(recipe.id)),
          ]
          const minLength = Math.max(existing.length, 4)
          const nextList =
            merged.length >= minLength ? merged.slice(0, minLength) : merged
          setRecipes(nextList)
        }

        if (fetchedIncreased || nextRecipes.length >= 4) {
          stopPolling('done')
          return
        }
      } catch (error) {
        if ((error as Error).name === 'AbortError') {
          return
        }
      }

      scheduleNext()
    }

    scheduleNext()

    return () => {
      cancelled = true
      if (timer) {
        clearTimeout(timer)
      }
      if (controller) {
        controller.abort()
      }
    }
  }, [shouldPoll, ingredientId, locale])

  return (
    <>
      {pollState === 'pending' && (
        <p className="text-xs" style={{ color: '#999' }}>
          {t('generationPending')}
        </p>
      )}
      {pollState === 'timeout' && (
        <p className="text-xs" style={{ color: '#999' }}>
          {t('generationTimeout')}
        </p>
      )}

      {recipes.length === 0 ? (
        <div className="py-12 text-center">
          <p className="text-lg" style={{ color: '#666' }}>
            {t('noRecipes')}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:gap-5 md:grid-cols-2 lg:grid-cols-4">
          {recipes.map((recipe) => (
            <Link key={recipe.id} href={`/recipes/${recipe.id}`} className="group block">
              <article
                className="overflow-hidden rounded-2xl transition-all group-hover:shadow-lg"
                style={{ backgroundColor: '#FFF' }}
              >
                <div className="relative h-48 w-full bg-gray-100">
                  {recipe.imageUrl ? (
                    <Image
                      src={recipe.imageUrl}
                      alt={recipe.name}
                      fill
                      className="object-cover"
                      sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 25vw"
                      unoptimized={isRemoteImage(recipe.imageUrl)}
                    />
                  ) : recipe.imageStatus === 'PENDING' ? (
                    <div
                      className="flex h-full w-full items-center justify-center gap-2 text-sm"
                      style={{ color: '#999' }}
                    >
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>画像生成中...</span>
                    </div>
                  ) : (
                    <div
                      className="flex h-full w-full items-center justify-center text-sm"
                      style={{ color: '#999' }}
                    >
                      {tCommon('imagePlaceholder')}
                    </div>
                  )}
                </div>
                <div className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h2
                      className="line-clamp-2 text-base font-bold"
                      style={{ color: '#2C2C2C' }}
                    >
                      {recipe.name}
                    </h2>
                    <span className="text-sm">
                      {renderSpiceIcons(recipe.spiceLevel)}
                    </span>
                  </div>
                  {recipe.description && (
                    <p className="text-sm line-clamp-2" style={{ color: '#666' }}>
                      {recipe.description}
                    </p>
                  )}
                  <div className="text-xs" style={{ color: '#999' }}>
                    {recipe.region && (
                      <span>
                        {tCommon('regionLabel', { region: recipe.region })}
                      </span>
                    )}
                  </div>
                </div>
              </article>
            </Link>
          ))}
        </div>
      )}

      {hasQuery && generateIngredientName && (
        <div className="flex justify-center">
          <GenerateMoreRecipesButton
            ingredientName={generateIngredientName}
            hints={userHints}
            excludeRecipeIds={recipes.map((recipe) => recipe.id)}
          />
        </div>
      )}
    </>
  )
}
