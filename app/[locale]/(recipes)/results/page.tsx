import { Suspense } from 'react'
import Image from 'next/image'
import { getTranslations } from 'next-intl/server'
import { Toaster } from 'react-hot-toast'
import { ArrowLeft, RotateCcw } from 'lucide-react'
import { Link } from '@/i18n/navigation'
import { LanguageSwitcher } from '@/components/language-switcher'
import { Button } from '@/components/ui/button'
import { ResultsRecipesClient } from '@/components/results-recipes-client'
import { ensureLocale } from '@/lib/request-locale'

type SearchParamsInit = Record<string, string | string[] | undefined>

type ResultsPageProps = {
  params: { locale: string } | Promise<{ locale: string }>
  searchParams?: SearchParamsInit | Promise<SearchParamsInit>
}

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

  const initialRecipes: [] = []
  const initialNextCursor = null
  const initialIsGenerating = generationPending
  const initialCurrentCount = 0
  const initialTargetCount = 4

  return (
    <div
      className="min-h-screen"
      style={{
        background:
          'linear-gradient(180deg, #FFF8EF 0%, #FBF8F3 38%, #F5EDE2 100%)',
      }}
    >
      <Toaster position="top-center" />
      <header
        className="sticky top-0 z-10 backdrop-blur-sm"
        style={{ backgroundColor: '#FFF8EFE6' }}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 md:px-6">
          <Button
            asChild
            variant="outline"
            size="icon"
            className="rounded-full border-[#E9DDCF] bg-white/90 shadow-sm"
          >
            <Link href="/" aria-label={t('backToScan')}>
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div className="flex items-center gap-2">
            <Button
              asChild
              variant="outline"
              className="rounded-full border-[#E9DDCF] bg-white/90 px-4 text-[#5C5040] shadow-sm"
            >
              <Link href="/">
                <RotateCcw className="h-4 w-4" />
                {t('scanAgain')}
              </Link>
            </Button>
            <Suspense fallback={null}>
              <LanguageSwitcher />
            </Suspense>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-5 md:px-6">
        <section className="relative max-w-4xl overflow-hidden rounded-[32px] border border-[#F0E7DA] bg-[#F7F0E5] shadow-[0_18px_50px_rgba(114,76,31,0.12)]">
          <div className="absolute inset-x-0 top-0 h-44 bg-[radial-gradient(circle_at_top_left,_rgba(232,119,34,0.42),_transparent_56%),linear-gradient(180deg,_rgba(255,255,255,0.18)_0%,_rgba(247,240,229,0.98)_92%)]" />
          <div className="absolute -right-8 top-4 opacity-15">
            <Image
              src="/logo-icon-only.png"
              alt=""
              width={140}
              height={140}
              className="rounded-[28px]"
            />
          </div>
          <div className="relative space-y-4 px-5 pb-5 pt-20">
            <div className="inline-flex rounded-full bg-[#DCFCE7] px-3 py-1 text-[11px] font-semibold text-[#008236] shadow-sm">
              {t('detectedLabel')}
            </div>
            <div className="space-y-1">
              <h1 className="text-[2.25rem] font-bold leading-none" style={{ color: '#1C1917' }}>
                {primaryDisplayIngredient}
              </h1>
              {secondaryDisplayIngredient && (
                <p className="text-sm" style={{ color: '#8A8173' }}>
                  {secondaryDisplayIngredient}
                </p>
              )}
              {identifiedNameLabel && (
                <p className="text-sm" style={{ color: '#8A8173' }}>
                  {t('identifiedName', { name: identifiedNameLabel })}
                </p>
              )}
            </div>
            <p className="text-sm leading-6" style={{ color: '#6B6255' }}>
              {hasQuery ? t('querySubtitle') : t('emptySubtitle')}
            </p>
          </div>
        </section>

        {hasQuery && (
          <div className="grid max-w-4xl gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
            {confidencePercent !== null && (
              <section className="rounded-[24px] border border-[#EAE1D6] bg-white p-5 shadow-sm">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold" style={{ color: '#57534D' }}>
                      {t('confidenceLabel')}
                    </p>
                    <span className="text-xl font-bold" style={{ color: '#16A34A' }}>
                      {confidencePercent}%
                    </span>
                  </div>
                  <div className="h-3 rounded-full" style={{ backgroundColor: '#EEE7DD' }}>
                    <div
                      className="h-3 rounded-full bg-gradient-to-r from-[#22C55E] to-[#16A34A]"
                      style={{ width: `${confidencePercent}%` }}
                    />
                  </div>
                  <p className="text-xs leading-5" style={{ color: '#9B9488' }}>
                    {t('confidenceNote')}
                  </p>
                </div>
              </section>
            )}

            <section className="rounded-[24px] border border-[#EAE1D6] bg-white p-5 shadow-sm">
              <div className="space-y-3">
                {detectionDescription && (
                  <p className="text-base leading-8" style={{ color: '#57534D' }}>
                    {detectionDescription}
                  </p>
                )}

                {alternativeCandidates.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold" style={{ color: '#9B9488' }}>
                      {t('alternativesLabel')}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {alternativeCandidates.map((candidate) => (
                        <span
                          key={candidate}
                          className="rounded-full border border-[#FFDDC2] bg-[#FFF7ED] px-3 py-1 text-xs"
                          style={{ color: '#E87722' }}
                        >
                          {candidate}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {userHints && (
                  <div className="space-y-2 border-t pt-4" style={{ borderColor: '#F1E6D9' }}>
                    <p className="text-xs font-semibold" style={{ color: '#9B9488' }}>
                      {t('userHintsLabel')}
                    </p>
                    <p className="whitespace-pre-wrap text-sm leading-6" style={{ color: '#6B6255' }}>
                      {userHints}
                    </p>
                  </div>
                )}
              </div>
            </section>
          </div>
        )}

        <section className="flex flex-col gap-2 rounded-[28px] border border-[#F0E7DA] bg-white/82 px-5 py-4 shadow-[0_14px_36px_rgba(28,25,23,0.06)]">
          <p className="text-lg font-bold text-[#2C2C2C]">
            {t('recipesSectionTitle')}
          </p>
          <p className="text-sm leading-6 text-[#6B6255]">
            {t('recipesSectionDescription')}
          </p>
        </section>

        <ResultsRecipesClient
          initialRecipes={initialRecipes}
          ingredientId={ingredientId}
          generationRequestId={generationRequestId}
          generationPending={generationPending}
          initialNextCursor={initialNextCursor}
          initialIsGenerating={initialIsGenerating}
          initialCurrentCount={initialCurrentCount}
          initialTargetCount={initialTargetCount}
          hasQuery={hasQuery}
          generateIngredientName={generateIngredientName}
          userHints={userHints}
          locale={locale}
        />

        <div className="flex justify-center pt-2">
          <Button
            asChild
            size="lg"
            className="h-14 w-full rounded-2xl shadow-[0_14px_30px_rgba(232,119,34,0.28)]"
            style={{ backgroundColor: '#E87722', color: 'white' }}
          >
            <Link href="/">{t('cta')}</Link>
          </Button>
        </div>
      </main>
    </div>
  )
}
