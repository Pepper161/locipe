import { Suspense } from 'react'
import Image from 'next/image'
import { getTranslations } from 'next-intl/server'
import { Toaster } from 'react-hot-toast'
import { Link } from '@/i18n/navigation'
import { LanguageSwitcher } from '@/components/language-switcher'
import { Button } from '@/components/ui/button'
import { ResultsRecipesClient } from '@/components/results-recipes-client'
import { getRecipeResultsPage } from '@/lib/recipe-results'
import { ensureLocale } from '@/lib/request-locale'
import type { LocalizedRecipeSummary } from '@/lib/recipe-summary'

type SearchParamsInit = Record<string, string | string[] | undefined>

type ResultsPageProps = {
  params: { locale: string } | Promise<{ locale: string }>
  searchParams?: SearchParamsInit | Promise<SearchParamsInit>
}

const RESULTS_PAGE_LIMIT = 6

const JAPANESE_CHAR_PATTERN = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9faf]/

function parseSearchParam(value?: string | string[]): string[] {
  if (!value) {
    return []
  }

  const values = Array.isArray(value) ? value : [value]

  return values
    .flatMap((entry) =>
      entry
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean)
    )
}

function getFirstParam(value?: string | string[]): string | undefined {
  if (!value) {
    return undefined
  }
  return Array.isArray(value) ? value[0] : value
}

function collectQueryTerms(params?: SearchParamsInit): string[] {
  const terms = new Set<string>()
  if (!params) {
    return []
  }

  ; (['ingredient', 'q', 'candidates'] as const).forEach((key) => {
    const value = params[key]
    parseSearchParam(value).forEach((term) => terms.add(term))
  })

  return Array.from(terms)
}

export default async function ResultsPage({
  params,
  searchParams,
}: ResultsPageProps) {
  const t = await getTranslations('results')
  const tCommon = await getTranslations('common')

  const resolvedParamsObj =
    params && typeof params === 'object' && 'then' in params
      ? await params
      : params

  const resolvedParams =
    typeof searchParams === 'object' && searchParams && 'then' in searchParams
      ? await searchParams
      : searchParams

  const locale = ensureLocale(resolvedParamsObj?.locale)
  const candidateTerms = collectQueryTerms(resolvedParams)
  const hasQuery = candidateTerms.length > 0

  const ingredients: Array<{ aliases?: string[]; name?: string; nameJa?: string }> = []

  const fallbackIngredient = tCommon('ingredientFallback')
  const ingredientJa = getFirstParam(resolvedParams?.ingredientJa)
  const primaryEnglish = getFirstParam(resolvedParams?.ingredient)
  const descriptionParam = getFirstParam(resolvedParams?.description)
  const descriptionJaParam = getFirstParam(resolvedParams?.descriptionJa)
  const descriptionEnParam = getFirstParam(resolvedParams?.descriptionEn)
  const generationPendingParam = getFirstParam(resolvedParams?.generationPending)
  const ingredientIdParam = Number(getFirstParam(resolvedParams?.ingredientId))
  const generationRequestIdParam = Number(
    getFirstParam(resolvedParams?.generationRequestId)
  )
  const generationPending = generationPendingParam === '1'
  const ingredientId = Number.isFinite(ingredientIdParam)
    ? ingredientIdParam
    : undefined
  const generationRequestId = Number.isFinite(generationRequestIdParam)
    ? generationRequestIdParam
    : undefined
  const detectionDescription =
    locale === 'ja'
      ? descriptionJaParam ?? descriptionParam ?? descriptionEnParam
      : descriptionEnParam ?? descriptionParam ?? descriptionJaParam
  const userHints = getFirstParam(resolvedParams?.hints)
  const confidenceRaw = Number(getFirstParam(resolvedParams?.confidence))
  const confidence =
    Number.isFinite(confidenceRaw) && confidenceRaw >= 0
      ? Math.min(confidenceRaw, 1)
      : null
  const confidencePercent =
    confidence !== null ? Math.round(confidence * 100) : null
  const alternativeCandidates = Array.from(
    new Set(parseSearchParam(resolvedParams?.candidates))
  ).filter(
    (candidate) =>
      !!candidate &&
      (!primaryEnglish ||
        candidate.toLowerCase() !== primaryEnglish.toLowerCase())
  )
  const ingredientRecord = ingredients[0]
  const firstNonJapaneseAlias = ingredientRecord?.aliases?.find(
    (alias) => !JAPANESE_CHAR_PATTERN.test(alias)
  )
  const ingredientNameEn =
    primaryEnglish ??
    firstNonJapaneseAlias ??
    ingredientRecord?.name ??
    candidateTerms[0] ??
    fallbackIngredient
  const ingredientNameJa =
    ingredientRecord?.nameJa ?? ingredientRecord?.name ?? candidateTerms[0] ?? fallbackIngredient
  const baseIngredientName =
    locale === 'ja' ? ingredientNameJa : ingredientNameEn
  const generateIngredientName =
    ingredientNameEn ?? primaryEnglish ?? baseIngredientName
  const primaryDisplayIngredient =
    locale === 'ja' ? ingredientJa ?? baseIngredientName : baseIngredientName

  let secondaryDisplayIngredient: string | null = null
  if (locale === 'ja') {
    const englishCandidate = primaryEnglish ?? baseIngredientName
    if (
      englishCandidate &&
      englishCandidate.toLowerCase() !== primaryDisplayIngredient.toLowerCase()
    ) {
      secondaryDisplayIngredient = englishCandidate
    }
  } else if (ingredientJa && ingredientJa !== primaryDisplayIngredient) {
    secondaryDisplayIngredient = ingredientJa
  }

  const identifiedNameLabel =
    locale === 'ja'
      ? ingredientJa ?? primaryEnglish ?? baseIngredientName
      : primaryEnglish ?? baseIngredientName

  let initialRecipes: LocalizedRecipeSummary[] = []
  let initialNextCursor: string | null = null
  let initialIsGenerating = generationPending
  let initialCurrentCount = 0
  const initialTargetCount = 4
  let initialDataLoaded = !generationRequestId

  if (generationRequestId) {
    const initialPayload = await getRecipeResultsPage({
      generationRequestId,
      ingredientId,
      limit: RESULTS_PAGE_LIMIT,
      locale,
    })

    initialRecipes = initialPayload.recipes
    initialNextCursor = initialPayload.nextCursor
    initialIsGenerating = initialPayload.isGenerating || generationPending
    initialCurrentCount = initialPayload.currentCount
    initialDataLoaded = true
  }

  return (
    <div className="min-h-screen" style={{ backgroundColor: '#FBF8F3' }}>
      <Toaster position="top-center" />
      <header
        className="sticky top-0 z-10 backdrop-blur-sm"
        style={{ backgroundColor: '#FBF8F3E6' }}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link href="/" className="flex items-center gap-3">
            <Image
              src="/logo-icon-only.png"
              alt="Locipe"
              width={36}
              height={36}
              className="rounded-lg"
            />
            <span className="text-2xl font-bold" style={{ color: '#E87722' }}>
              Locipe
            </span>
          </Link>
          <Suspense fallback={null}>
            <LanguageSwitcher />
          </Suspense>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-6 py-8">
        <div className="space-y-3 text-center md:text-left">
          <h1 className="text-3xl font-bold" style={{ color: '#2C2C2C' }}>
            {t('title', { ingredient: primaryDisplayIngredient })}
          </h1>
          <p className="text-base" style={{ color: '#666' }}>
            {hasQuery ? t('querySubtitle') : t('emptySubtitle')}
          </p>
        </div>

        {hasQuery && (
          <section
            className="space-y-4 rounded-2xl p-6"
            style={{ backgroundColor: '#FFF' }}
          >
            <div className="space-y-1">
              <p
                className="text-xs font-semibold tracking-wide"
                style={{ color: '#E87722' }}
              >
                {t('detectedLabel')}
              </p>
              <div className="flex flex-wrap items-baseline gap-3">
                <span className="text-2xl font-bold" style={{ color: '#2C2C2C' }}>
                  {primaryDisplayIngredient}
                </span>
                {secondaryDisplayIngredient && (
                  <span className="text-base" style={{ color: '#666' }}>
                    ({secondaryDisplayIngredient})
                  </span>
                )}
              </div>
              {identifiedNameLabel && (
                <p className="text-sm" style={{ color: '#999' }}>
                  {t('identifiedName', { name: identifiedNameLabel })}
                </p>
              )}
            </div>

            {detectionDescription && (
              <p className="text-sm leading-relaxed" style={{ color: '#666' }}>
                {detectionDescription}
              </p>
            )}

            {confidencePercent !== null && (
              <div className="space-y-2">
                <div
                  className="flex items-center justify-between text-xs"
                  style={{ color: '#999' }}
                >
                  <span>{t('confidenceLabel')}</span>
                  <span>{confidencePercent}%</span>
                </div>
                <div className="h-2 rounded-full" style={{ backgroundColor: '#F0E7DA' }}>
                  <div
                    className="h-2 rounded-full"
                    style={{
                      width: `${confidencePercent}%`,
                      backgroundColor: '#E87722',
                    }}
                  />
                </div>
              </div>
            )}

            {alternativeCandidates.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold" style={{ color: '#999' }}>
                  {t('alternativesLabel')}
                </p>
                <div className="flex flex-wrap gap-2">
                  {alternativeCandidates.map((candidate) => (
                    <span
                      key={candidate}
                      className="rounded-full px-3 py-1 text-xs"
                      style={{ backgroundColor: '#F5EFE6', color: '#5C5040' }}
                    >
                      {candidate}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {userHints && (
              <div className="border-t pt-4" style={{ borderColor: '#F0E7DA' }}>
                <p
                  className="mb-1 text-xs font-semibold"
                  style={{ color: '#999' }}
                >
                  {t('userHintsLabel')}
                </p>
                <p
                  className="whitespace-pre-wrap text-sm"
                  style={{ color: '#666' }}
                >
                  {userHints}
                </p>
              </div>
            )}
          </section>
        )}

        <ResultsRecipesClient
          initialRecipes={initialRecipes}
          ingredientId={ingredientId}
          generationRequestId={generationRequestId}
          generationPending={generationPending}
          initialNextCursor={initialNextCursor}
          initialIsGenerating={initialIsGenerating}
          initialCurrentCount={initialCurrentCount}
          initialTargetCount={initialTargetCount}
          initialDataLoaded={initialDataLoaded}
          hasQuery={hasQuery}
          generateIngredientName={generateIngredientName}
          userHints={userHints}
          locale={locale}
        />

        <div className="flex justify-center pt-4">
          <Button
            asChild
            size="lg"
            className="rounded-xl"
            style={{ backgroundColor: '#E87722', color: 'white' }}
          >
            <Link href="/">{t('cta')}</Link>
          </Button>
        </div>
      </main>
    </div>
  )
}
