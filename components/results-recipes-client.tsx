'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { Loader2 } from 'lucide-react'
import { useTranslations } from 'next-intl'

import { Link } from '@/i18n/navigation'
import { GenerateMoreRecipesButton } from '@/components/generate-more-recipes-button'
import type { LocalizedRecipe } from '@/lib/types'
import { cn } from '@/lib/utils'

type PollState = 'idle' | 'pending' | 'done' | 'timeout'

const isDev = process.env.NODE_ENV !== 'production'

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
  initialNextCursor?: string | null
  initialIsGenerating?: boolean
  initialCurrentCount?: number
  initialTargetCount?: number
  hasQuery: boolean
  generateIngredientName?: string | null
  userHints?: string | null
  locale: 'en' | 'ja'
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
  initialNextCursor = null,
  initialIsGenerating = generationPending,
  initialCurrentCount,
  initialTargetCount = 4,
  hasQuery,
  generateIngredientName,
  userHints,
  locale,
}: ResultsRecipesClientProps) {
  const t = useTranslations('results')
  const tCommon = useTranslations('common')
  const [recipes, setRecipes] = useState<LocalizedRecipe[]>(initialRecipes)
  const [currentCount, setCurrentCount] = useState<number>(
    Number.isFinite(initialCurrentCount)
      ? Number(initialCurrentCount)
      : initialRecipes.length
  )
  const [targetCount, setTargetCount] = useState<number>(initialTargetCount)
  const [isGenerating, setIsGenerating] = useState<boolean>(initialIsGenerating)
  const [manualGenerating, setManualGenerating] = useState(false)
  const [manualTargetCount, setManualTargetCount] = useState<number | null>(null)
  const hasConsumedPendingRef = useRef(false)
  const shouldPoll = Boolean(
    generationRequestId &&
      ((generationPending && !hasConsumedPendingRef.current) ||
        initialIsGenerating ||
        isGenerating)
  )
  const [nextCursor, setNextCursor] = useState<string | null>(initialNextCursor)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [warnOnLeave, setWarnOnLeave] = useState(false)
  const [ghostLineIndex, setGhostLineIndex] = useState(0)
  const [liveMessage, setLiveMessage] = useState<string | null>(null)
  const [justAddedIds, setJustAddedIds] = useState<Set<number | string>>(
    () => new Set()
  )
  const prefersReducedMotion = usePrefersReducedMotion()
  const [pollState, setPollState] = useState<PollState>(
    shouldPoll ? 'pending' : 'idle'
  )
  const [initialFetchDone, setInitialFetchDone] = useState(false)
  const recipesRef = useRef(recipes)
  const lastFetchedLengthRef = useRef<number>(initialRecipes.length)
  const previousRecipesLengthRef = useRef<number>(initialRecipes.length)
  const [retryKey, setRetryKey] = useState(0)
  const seenRecipeIdsRef = useRef<Set<number | string>>(
    new Set(initialRecipes.map((recipe) => recipe.id))
  )
  const hasLoadedMoreRef = useRef(false)
  const prefetchedImageIdsRef = useRef<Set<number | string>>(new Set())
  const prefetchRefreshLockRef = useRef(false)
  const currentRequestIdRef = useRef<number | null>(generationRequestId ?? null)
  const manualGeneratingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const logDev = useCallback(
    (...args: unknown[]) => {
      if (!isDev) return
      if (typeof window === 'undefined') return
      console.log('[results-recipes]', ...args)
    },
    []
  )

  const fetchPage = useCallback(
    async (cursor?: string | null, source: string = 'unknown') => {
      if (!generationRequestId) return null
      logDev('fetchPage:start', {
        source,
        cursor: cursor ?? null,
        generationRequestId,
        ingredientId: ingredientId ?? null,
      })
      const params = new URLSearchParams({
        generationRequestId: String(generationRequestId),
        limit: '20',
      })
      if (ingredientId) {
        params.set('ingredientId', String(ingredientId))
      }
      params.set('locale', locale)
      if (cursor) {
        params.set('cursor', cursor)
      }
      const response = await fetch(`/api/recipes?${params.toString()}`, {
        cache: 'no-store',
      })
      if (!response.ok) {
        logDev('fetchPage:failed', { source, status: response.status })
        return null
      }
      const payload = (await response.json()) as {
        recipes?: LocalizedRecipe[]
        nextCursor?: string | null
        currentCount?: number
        targetCount?: number
        isGenerating?: boolean
      }
      logDev('fetchPage:success', {
        source,
        returned: payload.recipes?.length ?? 0,
        nextCursor: payload.nextCursor ?? null,
        currentCount: payload.currentCount ?? null,
        targetCount: payload.targetCount ?? null,
        isGenerating: payload.isGenerating ?? null,
      })
      return payload
    },
    [generationRequestId, ingredientId, locale, logDev]
  )

  const applyRecipesSafe = useCallback(
    (
      incoming: LocalizedRecipe[],
      options?: { allowEmpty?: boolean; source?: string }
    ) => {
      const source = options?.source ?? 'unknown'
      const requestId = generationRequestId ?? null
      if (currentRequestIdRef.current !== requestId) {
        logDev('recipes:skip-stale', { source, requestId })
        return
      }
      setRecipes((prev) => {
        const allowEmpty = options?.allowEmpty ?? false
        if (incoming.length === 0 && prev.length > 0 && !allowEmpty) {
          logDev('recipes:keep', { source, incoming: 0, prev: prev.length })
          return prev
        }
        logDev('recipes:set', {
          source,
          incoming: incoming.length,
          prev: prev.length,
        })
        return incoming
      })
    },
    [generationRequestId, logDev]
  )

  const mergeRecipesSafe = useCallback(
    (incoming: LocalizedRecipe[], options?: { source?: string }) => {
      const source = options?.source ?? 'unknown'
      const requestId = generationRequestId ?? null
      if (currentRequestIdRef.current !== requestId) {
        logDev('recipes:skip-stale', { source, requestId })
        return
      }
      if (incoming.length === 0) {
        logDev('recipes:merge-skip', { source })
        return
      }
      setRecipes((prev) => {
        const nextIds = new Set(incoming.map((recipe) => recipe.id))
        const merged = [
          ...incoming,
          ...prev.filter((recipe) => !nextIds.has(recipe.id)),
        ]
        logDev('recipes:merge', {
          source,
          incoming: incoming.length,
          prev: prev.length,
          merged: merged.length,
        })
        return merged
      })
    },
    [generationRequestId, logDev]
  )

  useEffect(() => {
    if (generationPending && !hasConsumedPendingRef.current) {
      hasConsumedPendingRef.current = true
    }
  }, [generationPending])

  useEffect(() => {
    if (generationRequestId) return
    setInitialFetchDone(true)
    setManualGenerating(false)
  }, [generationRequestId])


  useEffect(() => {
    const nextId = generationRequestId ?? null
    if (currentRequestIdRef.current === nextId) {
      return
    }
    currentRequestIdRef.current = nextId
    setRecipes([])
    setJustAddedIds(new Set())
    seenRecipeIdsRef.current = new Set()
    prefetchedImageIdsRef.current = new Set()
    hasConsumedPendingRef.current = false
    prefetchRefreshLockRef.current = false
    hasLoadedMoreRef.current = false
    previousRecipesLengthRef.current = 0
    setManualGenerating(false)
    if (manualGeneratingTimeoutRef.current) {
      clearTimeout(manualGeneratingTimeoutRef.current)
      manualGeneratingTimeoutRef.current = null
    }
    setNextCursor(initialNextCursor ?? null)
    setIsLoadingMore(false)
    setManualTargetCount(null)
    setCurrentCount(
      Number.isFinite(initialCurrentCount)
        ? Number(initialCurrentCount)
        : 0
    )
    setTargetCount(initialTargetCount)
    setIsGenerating(initialIsGenerating)
    setInitialFetchDone(false)
    setPollState(nextId ? 'pending' : 'idle')
    setRetryKey((value) => value + 1)
    logDev('request:reset', { generationRequestId: nextId })
  }, [
    generationRequestId,
    initialCurrentCount,
    initialIsGenerating,
    initialNextCursor,
    initialTargetCount,
    logDev,
  ])

  const ghostCopy: GhostCopy = {
    title: t('generationGhostTitle'),
    subtitle: t('generationGhostSubtitle'),
    lines: (t.raw('generationGhostLines') as unknown as string[]) ?? [],
  }
  const ghostLine =
    ghostCopy.lines.length > 0
      ? ghostCopy.lines[ghostLineIndex % ghostCopy.lines.length]
      : ''
  const effectiveTargetCount = Math.max(
    targetCount,
    manualTargetCount ?? 0
  )
  const remainingCount = Math.max(0, effectiveTargetCount - currentCount)
  const shouldShowGenerating =
    Boolean(generationRequestId) && (isGenerating || manualGenerating)
  const placeholderCount =
    shouldShowGenerating && pollState === 'pending' && currentCount < effectiveTargetCount
      ? Math.max(0, Math.min(remainingCount, effectiveTargetCount))
      : 0
  const displayPlaceholderCount =
    recipes.length === 0 && !initialFetchDone
      ? Math.max(1, Math.min(4, effectiveTargetCount))
      : placeholderCount
  const featuredRecipe = recipes[0]
  const secondaryRecipes = recipes.slice(1)

  const placeholders = Array.from({ length: displayPlaceholderCount }, (_, index) => (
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
          current: Math.min(currentCount, effectiveTargetCount),
          target: effectiveTargetCount,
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
    if (!generationRequestId) {
      return
    }
    let cancelled = false
    const run = async () => {
      const payload = await fetchPage(null, 'initial-load')
      if (!payload || cancelled) {
        if (!cancelled) {
          setInitialFetchDone(true)
        }
        return
      }
      const nextRecipes = Array.isArray(payload.recipes) ? payload.recipes : []
      applyRecipesSafe(nextRecipes, {
        allowEmpty: recipesRef.current.length === 0,
        source: 'initial-load',
      })
      setNextCursor(payload.nextCursor ?? null)
      if (Number.isFinite(payload.currentCount)) {
        setCurrentCount(Number(payload.currentCount))
      }
      if (Number.isFinite(payload.targetCount)) {
        setTargetCount(Number(payload.targetCount))
      }
      if (typeof payload.isGenerating === 'boolean') {
        setIsGenerating(payload.isGenerating)
      }
      setInitialFetchDone(true)
    }
    void run()
    return () => {
      cancelled = true
    }
  }, [generationRequestId, fetchPage, applyRecipesSafe])

  useEffect(() => {
    if (!generationRequestId) return
    const refresh = async () => {
      const payload = await fetchPage(null, 'visibility-refresh')
      if (!payload) return
      const nextRecipes = Array.isArray(payload.recipes) ? payload.recipes : []
      applyRecipesSafe(nextRecipes, { source: 'visibility-refresh' })
      if (!hasLoadedMoreRef.current) {
        setNextCursor(payload.nextCursor ?? null)
      }
      if (Number.isFinite(payload.currentCount)) {
        setCurrentCount(Number(payload.currentCount))
      }
      if (Number.isFinite(payload.targetCount)) {
        setTargetCount(Number(payload.targetCount))
      }
      if (typeof payload.isGenerating === 'boolean') {
        setIsGenerating(payload.isGenerating)
      }
    }
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        setJustAddedIds(new Set())
        void refresh()
      }
    }
    const handleFocus = () => {
      setJustAddedIds(new Set())
      void refresh()
    }
    document.addEventListener('visibilitychange', handleVisibility)
    window.addEventListener('focus', handleFocus)
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility)
      window.removeEventListener('focus', handleFocus)
    }
  }, [generationRequestId, fetchPage, applyRecipesSafe])

  useEffect(() => {
    if (!warnOnLeave) return
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handler)
    return () => {
      window.removeEventListener('beforeunload', handler)
    }
  }, [warnOnLeave])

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
    if (
      manualTargetCount !== null &&
      recipes.length >= manualTargetCount
    ) {
      setManualTargetCount(null)
    }
    if (manualGenerating) {
      setManualGenerating(false)
      if (manualGeneratingTimeoutRef.current) {
        clearTimeout(manualGeneratingTimeoutRef.current)
        manualGeneratingTimeoutRef.current = null
      }
    }
    return () => clearTimeout(timer)
  }, [recipes, t, manualTargetCount, manualGenerating])

  useEffect(() => {
    const previousLength = previousRecipesLengthRef.current
    if (manualGenerating && recipes.length > previousLength) {
      setManualGenerating(false)
      if (manualGeneratingTimeoutRef.current) {
        clearTimeout(manualGeneratingTimeoutRef.current)
        manualGeneratingTimeoutRef.current = null
      }
    }
    previousRecipesLengthRef.current = recipes.length
  }, [recipes.length, manualGenerating])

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

    const run = async () => {
      try {
        logDev('prefetch:request', {
          recipeIds: targetIds,
          generationRequestId: generationRequestId ?? null,
        })
        const response = await fetch('/api/recipes/prefetch-images', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            recipeIds: targetIds,
            generationRequestId: generationRequestId ?? null,
          }),
        })
        const data = await response.json().catch(() => null)
        const scheduled = Array.isArray(data?.scheduled) ? data.scheduled : []
        logDev('prefetch:response', {
          recipeIds: targetIds,
          status: response.status,
          scheduled,
          skipped: Array.isArray(data?.skipped) ? data.skipped : [],
        })
        if (scheduled.length > 0) {
          const prefetched = prefetchedImageIdsRef.current
          scheduled.forEach((id: number | string) => prefetched.add(id))
        }
        if (
          !prefetchRefreshLockRef.current &&
          response.ok &&
          scheduled.length > 0
        ) {
          prefetchRefreshLockRef.current = true
          const refreshPayload = await fetchPage(null, 'prefetch-refresh')
          if (refreshPayload) {
            const refreshed = Array.isArray(refreshPayload.recipes)
              ? refreshPayload.recipes
              : []
            applyRecipesSafe(refreshed, { source: 'prefetch-refresh' })
            if (!hasLoadedMoreRef.current) {
              setNextCursor(refreshPayload.nextCursor ?? null)
            }
            if (Number.isFinite(refreshPayload.currentCount)) {
              setCurrentCount(Number(refreshPayload.currentCount))
            }
            if (Number.isFinite(refreshPayload.targetCount)) {
              setTargetCount(Number(refreshPayload.targetCount))
            }
            if (typeof refreshPayload.isGenerating === 'boolean') {
              setIsGenerating(refreshPayload.isGenerating)
            }
          }
          setTimeout(() => {
            prefetchRefreshLockRef.current = false
          }, 1500)
        }
      } catch (error) {
        console.error('prefetch images failed', error)
        logDev('prefetch:error', { recipeIds: targetIds, error })
      }
    }

    void run()
  }, [recipes, generationRequestId, logDev, fetchPage, applyRecipesSafe])

  useEffect(() => {
    if (!shouldPoll) {
      return
    }

    let cancelled = false
    let attempts = 0
    let timer: NodeJS.Timeout | null = null
    lastFetchedLengthRef.current = initialRecipes.length

    const stopPolling = (state: PollState) => {
      if (cancelled) return
      if (manualGenerating && state !== 'timeout') {
        logDev('poll:hold-manual', { state, attempts })
        return
      }
      logDev('poll:stop', { state, attempts })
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
      logDev('poll:tick', { attempts })
      try {
        const payload = await fetchPage(null, 'poll')
        if (!payload) {
          scheduleNext()
          return
        }
        const nextRecipes = Array.isArray(payload?.recipes)
          ? payload.recipes
          : []
        if (!hasLoadedMoreRef.current) {
          setNextCursor(payload?.nextCursor ?? null)
        }
        if (Number.isFinite(payload?.currentCount)) {
          setCurrentCount(Number(payload.currentCount))
        }
        if (Number.isFinite(payload?.targetCount)) {
          setTargetCount(Number(payload.targetCount))
        }
        if (typeof payload?.isGenerating === 'boolean') {
          setIsGenerating(payload.isGenerating)
        }
        lastFetchedLengthRef.current = nextRecipes.length

        mergeRecipesSafe(nextRecipes, { source: 'poll' })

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
          (resolvedCount >= resolvedTarget && !resolvedIsGenerating) ||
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

    logDev('poll:start', {
      generationRequestId,
      shouldPoll,
      initialRecipesLength: initialRecipes.length,
    })
    scheduleNext()

    return () => {
      cancelled = true
      if (timer) {
        clearTimeout(timer)
      }
    }
  }, [
    shouldPoll,
    generationRequestId,
    initialRecipes.length,
    retryKey,
    targetCount,
    isGenerating,
    manualGenerating,
    fetchPage,
    logDev,
    mergeRecipesSafe,
  ])

  const handleLoadMore = async () => {
    if (!generationRequestId || !nextCursor || isLoadingMore) return
    setIsLoadingMore(true)
    hasLoadedMoreRef.current = true
    try {
      const payload = await fetchPage(nextCursor, 'load-more')
      if (!payload) return
      const newRecipes = Array.isArray(payload?.recipes) ? payload.recipes : []
      setNextCursor(payload?.nextCursor ?? null)
      if (Number.isFinite(payload?.currentCount)) {
        setCurrentCount(Number(payload.currentCount))
      }
      if (Number.isFinite(payload?.targetCount)) {
        setTargetCount(Number(payload.targetCount))
      }
      if (typeof payload?.isGenerating === 'boolean') {
        setIsGenerating(payload.isGenerating)
      }
      if (newRecipes.length > 0) {
        setRecipes((prev) => {
          const existingIds = new Set(prev.map((recipe) => recipe.id))
          const unique = newRecipes.filter((recipe) => !existingIds.has(recipe.id))
          logDev('recipes:append', {
            source: 'load-more',
            incoming: newRecipes.length,
            unique: unique.length,
          })
          return unique.length > 0 ? [...prev, ...unique] : prev
        })
      }
    } catch (error) {
      console.error('load more recipes failed', error)
    } finally {
      setIsLoadingMore(false)
    }
  }

  useEffect(() => {
    logDev('state:summary', {
      recipesLength: recipes.length,
      recipeOrder: recipes.map((recipe) => recipe.id),
      recipeImageStatus: recipes.map((recipe) => ({
        id: recipe.id,
        imageStatus: recipe.imageStatus ?? null,
        hasImageUrl: Boolean(recipe.imageUrl),
      })),
      currentCount,
      targetCount,
      isGenerating,
      pollState,
      nextCursor: nextCursor ?? null,
      placeholderCount,
    })
  }, [
    recipes,
    currentCount,
    targetCount,
    isGenerating,
    pollState,
    nextCursor,
    placeholderCount,
    logDev,
  ])

  useEffect(() => {
    if (!isDev || typeof window === 'undefined') return
    const nodes = Array.from(
      document.querySelectorAll<HTMLElement>('[data-recipe-card]')
    )
    if (nodes.length === 0) return
    const snapshot = nodes.map((node) => {
      const style = window.getComputedStyle(node)
      return {
        id: node.dataset.recipeCardId ?? null,
        opacity: style.opacity,
        visibility: style.visibility,
        transform: style.transform,
        zIndex: style.zIndex,
        overflow: style.overflow,
        position: style.position,
        display: style.display,
        pointerEvents: style.pointerEvents,
      }
    })
    logDev('dom:cards', snapshot)
  }, [recipes, logDev])

  return (
    <>
      {pollState === 'pending' && (
        <p className="text-xs" style={{ color: '#999' }} aria-live="polite">
          {isGenerating
            ? currentCount < targetCount
              ? t('generationProgress', {
                  current: Math.min(currentCount, effectiveTargetCount),
                  target: effectiveTargetCount,
                })
              : t('generationPending')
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
            {initialFetchDone && !shouldShowGenerating
              ? pollState === 'timeout'
                ? t('generationTimeout')
                : t('noRecipes')
              : shouldShowGenerating
                ? currentCount < targetCount
                  ? t('generationProgress', {
                      current: Math.min(currentCount, effectiveTargetCount),
                      target: effectiveTargetCount,
                    })
                  : t('generationPending')
                : t('generationPending')}
          </p>
          {placeholders.length > 0 && (
            <div className="mt-6 grid gap-4 sm:gap-5 md:grid-cols-2 xl:grid-cols-4">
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
        <div className="space-y-5" aria-live="polite">
          {featuredRecipe && (
            <Link
              href={`/recipes/${featuredRecipe.id}`}
              className="group block"
              onClickCapture={() => {
                logDev('card:click', { recipeId: featuredRecipe.id })
              }}
            >
              <article className="overflow-hidden rounded-[28px] border border-[#EADFD1] bg-white shadow-[0_18px_50px_rgba(78,56,30,0.12)] transition-all duration-300 ease-out group-hover:-translate-y-0.5 group-hover:shadow-[0_24px_60px_rgba(78,56,30,0.18)] lg:grid lg:grid-cols-[minmax(0,1.15fr)_minmax(320px,0.85fr)]">
                <div className="relative h-60 w-full bg-[#F5EFE6] lg:h-full lg:min-h-[320px]">
                  {featuredRecipe.imageUrl ? (
                    <Image
                      src={featuredRecipe.imageUrl}
                      alt={featuredRecipe.name}
                      fill
                      className="object-cover"
                      sizes="(max-width: 768px) 100vw, 420px"
                      unoptimized={isRemoteImage(featuredRecipe.imageUrl)}
                    />
                  ) : featuredRecipe.imageStatus === 'PENDING' ? (
                    <div
                      className="flex h-full w-full items-center justify-center gap-2 text-sm"
                      style={{ color: '#999' }}
                    >
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>{tCommon('imageGenerating')}</span>
                    </div>
                  ) : (
                    <div
                      className="flex h-full w-full items-center justify-center text-sm"
                      style={{ color: '#999' }}
                    >
                      {tCommon('imagePlaceholder')}
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[rgba(28,25,23,0.68)] via-[rgba(28,25,23,0.14)] to-transparent" />
                  <div className="absolute left-4 top-4 rounded-full bg-[#DCFCE7] px-3 py-1 text-[11px] font-semibold text-[#008236] shadow-sm">
                    {t('featuredRecipeLabel')}
                  </div>
                  <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between gap-3 text-white">
                    <div className="space-y-1">
                      <h2 className="text-[1.75rem] font-bold leading-tight drop-shadow-sm">
                        {featuredRecipe.name}
                      </h2>
                      {featuredRecipe.region && (
                        <p className="text-sm text-white/80">
                          {tCommon('regionLabel', { region: featuredRecipe.region })}
                        </p>
                      )}
                    </div>
                    <span className="rounded-full bg-white/15 px-3 py-1 text-sm backdrop-blur-sm">
                      {renderSpiceIcons(featuredRecipe.spiceLevel)}
                    </span>
                  </div>
                </div>
                <div className="space-y-4 p-5 lg:flex lg:flex-col lg:justify-between lg:p-7">
                  {featuredRecipe.description && (
                    <p className="text-base leading-8" style={{ color: '#57534D' }}>
                      {featuredRecipe.description}
                    </p>
                  )}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex flex-wrap gap-2">
                      {featuredRecipe.region && (
                        <span
                          className="rounded-full border border-[#FFDDC2] bg-[#FFF7ED] px-3 py-1 text-xs"
                          style={{ color: '#E87722' }}
                        >
                          {tCommon('regionLabel', { region: featuredRecipe.region })}
                        </span>
                      )}
                      <span
                        className="rounded-full border border-[#EEE2D3] bg-[#F8F4ED] px-3 py-1 text-xs"
                        style={{ color: '#7A6F5D' }}
                      >
                        {renderSpiceIcons(featuredRecipe.spiceLevel)}
                      </span>
                    </div>
                    <span className="text-sm font-semibold" style={{ color: '#E87722' }}>
                      {t('viewRecipeButton')}
                    </span>
                  </div>
                </div>
              </article>
            </Link>
          )}

          {secondaryRecipes.length > 0 && (
            <div className="space-y-3">
              <p className="text-sm font-semibold" style={{ color: '#7A6F5D' }}>
                {t('otherRecipesLabel')}
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {secondaryRecipes.map((recipe) => {
                  const isJustAdded = justAddedIds.has(recipe.id)
                  return (
                    <Link
                      key={recipe.id}
                      href={`/recipes/${recipe.id}`}
                      data-recipe-card
                      data-recipe-card-id={recipe.id}
                      onClickCapture={() => {
                        logDev('card:click', { recipeId: recipe.id })
                      }}
                      className={cn(
                        'group block transition-all duration-300 ease-out',
                        isJustAdded ? 'scale-95' : 'scale-100'
                      )}
                    >
                      <article className="overflow-hidden rounded-[22px] border border-[#EADFD1] bg-white transition-all duration-300 ease-out group-hover:shadow-lg">
                        <div className="relative h-28 w-full bg-gray-100">
                          {recipe.imageUrl ? (
                            <Image
                              src={recipe.imageUrl}
                              alt={recipe.name}
                              fill
                              className="object-cover"
                              sizes="(max-width: 768px) 50vw, 200px"
                              unoptimized={isRemoteImage(recipe.imageUrl)}
                            />
                          ) : recipe.imageStatus === 'PENDING' ? (
                            <div
                              className="flex h-full w-full items-center justify-center gap-2 px-3 text-xs"
                              style={{ color: '#999' }}
                            >
                              <Loader2 className="h-4 w-4 animate-spin" />
                              <span>{tCommon('imageGenerating')}</span>
                            </div>
                          ) : (
                            <div
                              className="flex h-full w-full items-center justify-center px-3 text-xs"
                              style={{ color: '#999' }}
                            >
                              {tCommon('imagePlaceholder')}
                            </div>
                          )}
                        </div>
                        <div className="space-y-2 p-3">
                          <div className="flex items-start justify-between gap-2">
                            <h3
                              className="line-clamp-2 text-sm font-bold"
                              style={{ color: '#2C2C2C' }}
                            >
                              {recipe.name}
                            </h3>
                            <span className="text-xs">
                              {renderSpiceIcons(recipe.spiceLevel)}
                            </span>
                          </div>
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
              </div>
            </div>
          )}

          {manualGenerating && (
            <div className="grid gap-4 sm:gap-5 md:grid-cols-2 xl:grid-cols-4">
              {placeholders}
            </div>
          )}

          {!manualGenerating && placeholders.length > 0 && (
            <div className="grid gap-4 sm:gap-5 md:grid-cols-2 xl:grid-cols-4">
              {placeholders}
            </div>
          )}
        </div>
      )}

      {nextCursor && (
        <div className="flex justify-center pt-4">
          <button
            type="button"
            onClick={handleLoadMore}
            disabled={isLoadingMore}
            className="rounded-xl border px-4 py-2 text-sm transition-opacity"
            style={{
              borderColor: '#F0E7DA',
              color: '#5C5040',
              backgroundColor: '#FFF',
              opacity: isLoadingMore ? 0.6 : 1,
            }}
          >
            {isLoadingMore ? t('loadMoreLoading') : t('loadMore')}
          </button>
        </div>
      )}

      {hasQuery && generateIngredientName && (
        <div className="flex justify-center">
          <GenerateMoreRecipesButton
            ingredientName={generateIngredientName}
            hints={userHints}
            excludeRecipeIds={recipes.map((recipe) => recipe.id)}
            onTriggered={() => {
              setManualGenerating(true)
              setIsGenerating(true)
              setManualTargetCount(
                Math.max(currentCount + 1, effectiveTargetCount)
              )
              setWarnOnLeave(true)
              setTimeout(() => setWarnOnLeave(false), 30000)
              if (manualGeneratingTimeoutRef.current) {
                clearTimeout(manualGeneratingTimeoutRef.current)
              }
              manualGeneratingTimeoutRef.current = setTimeout(() => {
                setManualGenerating(false)
                setPollState('timeout')
                manualGeneratingTimeoutRef.current = null
              }, 45000)
              if (pollState !== 'pending') {
                setPollState('pending')
                setRetryKey((value) => value + 1)
              }
            }}
          />
        </div>
      )}
    </>
  )
}
