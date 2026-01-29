'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { Loader2 } from 'lucide-react'
import { useTranslations } from 'next-intl'

import { Link } from '@/i18n/navigation'
import { GenerateMoreRecipesButton } from '@/components/generate-more-recipes-button'
import type { LocalizedRecipe, SupportedLocale } from '@/lib/types'

type PollState = 'idle' | 'pending' | 'done' | 'timeout'

type GhostCopy = {
  title: string
  subtitle: string
  lines: string[]
}

type ResultsRecipesClientProps = {
  initialRecipes: LocalizedRecipe[]
  ingredientId?: number | null
  generationRequestId?: number | null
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

function usePrefersReducedMotion() {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false)

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) {
      return
    }
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setPrefersReducedMotion(media.matches)
    update()
    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', update)
      return () => media.removeEventListener('change', update)
    }
    media.addListener(update)
    return () => media.removeListener(update)
  }, [])

  return prefersReducedMotion
}

export function ResultsRecipesClient({
  initialRecipes,
  ingredientId,
  generationRequestId,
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
  const [currentCount, setCurrentCount] = useState<number>(initialRecipes.length)
  const [targetCount, setTargetCount] = useState<number>(4)
  const [isGenerating, setIsGenerating] = useState<boolean>(generationPending)
  const [ghostLineIndex, setGhostLineIndex] = useState(0)
  const [liveMessage, setLiveMessage] = useState<string | null>(null)
  const [justAddedIds, setJustAddedIds] = useState<Set<number | string>>(
    () => new Set()
  )
  const prefersReducedMotion = usePrefersReducedMotion()
  const [pollState, setPollState] = useState<PollState>(
    shouldPoll ? 'pending' : 'idle'
  )
  const recipesRef = useRef(recipes)
  const lastFetchedLengthRef = useRef<number>(initialRecipes.length)
  const [retryKey, setRetryKey] = useState(0)
  const seenRecipeIdsRef = useRef<Set<number | string>>(
    new Set(initialRecipes.map((recipe) => recipe.id))
  )
  const prefetchedImageIdsRef = useRef<Set<number | string>>(new Set())

  const ghostCopy: GhostCopy = {
    title: t('generationGhostTitle'),
    subtitle: t('generationGhostSubtitle'),
    lines: (t.raw('generationGhostLines') as unknown as string[]) ?? [],
  }
  const ghostLine =
    ghostCopy.lines.length > 0
      ? ghostCopy.lines[ghostLineIndex % ghostCopy.lines.length]
      : ''
  const remainingCount = Math.max(0, targetCount - currentCount)
  const placeholderCount =
    isGenerating && pollState === 'pending'
      ? Math.max(0, Math.min(remainingCount, targetCount))
      : 0

  const placeholders = Array.from({ length: placeholderCount }, (_, index) => (
    <div
      key={`placeholder-${index}`}
      className="relative overflow-hidden rounded-2xl border border-dashed transition-all duration-300 ease-out"
      style={{ borderColor: '#F0E7DA', backgroundColor: '#FFF' }}
    >
      <div
        className="absolute right-3 top-3 rounded-full px-2 py-1 text-[11px] font-semibold"
        style={{ backgroundColor: '#F5EFE6', color: '#5C5040' }}
      >
        {t('generationGhostBadge', {
          current: Math.min(currentCount, targetCount),
          target: targetCount,
          remaining: remainingCount,
        })}
      </div>
      <div className="h-48 w-full animate-pulse" style={{ backgroundColor: '#F5EFE6' }} />
      <div className="space-y-2 p-4 text-left">
        <p className="text-sm font-semibold" style={{ color: '#2C2C2C' }}>
          {ghostCopy.title}
        </p>
        <p className="text-xs" style={{ color: '#666' }}>
          {ghostCopy.subtitle}
        </p>
        {ghostLine && (
          <p className="text-xs" style={{ color: '#999' }}>
            {ghostLine}
          </p>
        )}
      </div>
    </div>
  ))

  useEffect(() => {
    recipesRef.current = recipes
  }, [recipes])

  useEffect(() => {
    if (prefersReducedMotion) {
      return
    }
    const linesRaw = t.raw('generationGhostLines') as unknown
    const lines = Array.isArray(linesRaw) ? linesRaw : []
    if (lines.length <= 1) {
      return
    }
    const timer = setInterval(() => {
      setGhostLineIndex((current) => (current + 1) % lines.length)
    }, 3000)
    return () => clearInterval(timer)
  }, [prefersReducedMotion, t])

  useEffect(() => {
    const seen = seenRecipeIdsRef.current
    const newlyAdded = recipes.filter((recipe) => !seen.has(recipe.id))
    if (newlyAdded.length === 0) {
      return
    }
    newlyAdded.forEach((recipe) => seen.add(recipe.id))
    setJustAddedIds((prev) => {
      const next = new Set(prev)
      newlyAdded.forEach((recipe) => next.add(recipe.id))
      return next
    })
    const message = t('generationAddedAria', {
      count: newlyAdded.length,
      total: recipes.length,
    })
    setLiveMessage(message)
    const timer = setTimeout(() => {
      setJustAddedIds((prev) => {
        const next = new Set(prev)
        newlyAdded.forEach((recipe) => next.delete(recipe.id))
        return next
      })
      setLiveMessage(null)
    }, 600)
    return () => clearTimeout(timer)
  }, [recipes, t])

  useEffect(() => {
    if (recipes.length === 0) {
      return
    }
    const prefetched = prefetchedImageIdsRef.current
    const targetIds = recipes
      .filter(
        (recipe) =>
          !recipe.imageUrl &&
          (recipe.imageStatus === 'NONE' || recipe.imageStatus === 'FAILED') &&
          !prefetched.has(recipe.id)
      )
      .map((recipe) => recipe.id)
      .slice(0, 4)

    if (targetIds.length === 0) {
      return
    }

    targetIds.forEach((id) => prefetched.add(id))

    const run = async () => {
      try {
        await fetch('/api/recipes/prefetch-images', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            recipeIds: targetIds,
            generationRequestId: generationRequestId ?? null,
          }),
        })
      } catch (error) {
        console.error('prefetch images failed', error)
      }
    }

    void run()
  }, [recipes, generationRequestId])

  useEffect(() => {
    if (!shouldPoll) {
      return
    }

    let cancelled = false
    let attempts = 0
    let timer: NodeJS.Timeout | null = null
    let controller: AbortController | null = null
    lastFetchedLengthRef.current = initialRecipes.length

    const stopPolling = (state: PollState) => {
      if (cancelled) return
      setPollState(state)
    }

    const scheduleNext = () => {
      if (cancelled) return
      if (attempts >= 20) {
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
        const params = new URLSearchParams({
          ingredientId: String(ingredientId),
          locale,
        })
        if (generationRequestId) {
          params.set('generationRequestId', String(generationRequestId))
        }
        const response = await fetch(`/api/recipes?${params.toString()}`, {
          signal: controller.signal,
          cache: 'no-store',
        })
        if (!response.ok) {
          scheduleNext()
          return
        }
        const payload = (await response.json()) as {
          recipes?: LocalizedRecipe[]
          currentCount?: number
          targetCount?: number
          isGenerating?: boolean
        }
        const nextRecipes = Array.isArray(payload?.recipes)
          ? payload.recipes
          : []
        if (Number.isFinite(payload?.currentCount)) {
          setCurrentCount(Number(payload.currentCount))
        }
        if (Number.isFinite(payload?.targetCount)) {
          setTargetCount(Number(payload.targetCount))
        }
        if (typeof payload?.isGenerating === 'boolean') {
          setIsGenerating(payload.isGenerating)
        }
        const prevFetchedLength = lastFetchedLengthRef.current
        const fetchedIncreased = nextRecipes.length > prevFetchedLength
        lastFetchedLengthRef.current = nextRecipes.length

        if (nextRecipes.length > 0) {
          const existing = recipesRef.current
          const nextIds = new Set(nextRecipes.map((recipe) => recipe.id))
          const merged = [
            ...nextRecipes,
            ...existing.filter((recipe) => !nextIds.has(recipe.id)),
          ]
          setRecipes(merged)
        }

        const resolvedTarget = Number.isFinite(payload?.targetCount)
          ? Number(payload?.targetCount)
          : targetCount
        const resolvedCount = Number.isFinite(payload?.currentCount)
          ? Number(payload?.currentCount)
          : nextRecipes.length
        const resolvedIsGenerating =
          typeof payload?.isGenerating === 'boolean'
            ? payload.isGenerating
            : isGenerating
        if (
          resolvedCount >= resolvedTarget ||
          nextRecipes.length >= resolvedTarget ||
          (nextRecipes.length > 0 && resolvedIsGenerating === false)
        ) {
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
  }, [shouldPoll, ingredientId, generationRequestId, locale, initialRecipes.length, retryKey, targetCount])

  return (
    <>
      {pollState === 'pending' && (
        <p className="text-xs" style={{ color: '#999' }} aria-live="polite">
          {isGenerating
            ? t('generationProgress', {
                current: Math.min(currentCount, targetCount),
                target: targetCount,
              })
            : t('generationPending')}
        </p>
      )}
      <div className="sr-only" aria-live="polite">
        {liveMessage ?? ''}
      </div>
      {pollState === 'timeout' && (
        <p className="text-xs" style={{ color: '#999' }}>
          {t('generationTimeout')}
        </p>
      )}

      {recipes.length === 0 ? (
        <div className="py-12 text-center">
          <p className="text-lg" style={{ color: '#666' }}>
            {pollState === 'pending'
              ? isGenerating
                ? t('generationProgress', {
                    current: Math.min(currentCount, targetCount),
                    target: targetCount,
                  })
                : t('generationPending')
              : pollState === 'timeout'
                ? t('generationTimeout')
                : t('noRecipes')}
          </p>
          {placeholders.length > 0 && (
            <div className="mt-6 grid gap-4 sm:gap-5 md:grid-cols-2 lg:grid-cols-4">
              {placeholders}
            </div>
          )}
          {pollState === 'timeout' && (
            <button
              type="button"
              onClick={() => {
                setPollState('pending')
                setRetryKey((value) => value + 1)
              }}
              className="mt-4 text-sm underline"
              style={{ color: '#E87722' }}
            >
              {t('generationRetry')}
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-4 sm:gap-5 md:grid-cols-2 lg:grid-cols-4" aria-live="polite">
          {recipes.map((recipe) => {
            const isJustAdded = justAddedIds.has(recipe.id)
            return (
              <Link
                key={recipe.id}
                href={`/recipes/${recipe.id}`}
                className={`group block transition-all duration-300 ease-out ${
                  isJustAdded ? 'opacity-0 scale-95' : 'opacity-100 scale-100'
                }`}
              >
            <article
              className="overflow-hidden rounded-2xl transition-all duration-300 ease-out group-hover:shadow-lg"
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
            )
          })}
          {placeholders}
        </div>
      )}

      {hasQuery && generateIngredientName && (
        <div className="flex justify-center">
          <GenerateMoreRecipesButton
            ingredientName={generateIngredientName}
            hints={userHints}
            excludeRecipeIds={recipes.map((recipe) => recipe.id)}
            locale={locale}
            onGenerated={(recipe) => {
              setRecipes((prev) => {
                if (prev.some((item) => item.id === recipe.id)) {
                  return prev
                }
                return [recipe, ...prev]
              })
              setCurrentCount((prev) => prev + 1)
            }}
          />
        </div>
      )}
    </>
  )
}
