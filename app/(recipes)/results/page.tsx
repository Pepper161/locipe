import Image from 'next/image'
import Link from 'next/link'

import { Button } from '@/components/ui/button'
import { findRecipesByIngredientTerms } from '@/lib/ingredients'

type SearchParamsInit = Record<string, string | string[] | undefined>

type ResultsPageProps = {
  searchParams?: SearchParamsInit | Promise<SearchParamsInit>
}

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

  ;(['ingredient', 'q', 'candidates'] as const).forEach((key) => {
    const value = params[key]
    parseSearchParam(value).forEach((term) => terms.add(term))
  })

  return Array.from(terms)
}

function renderSpiceIcons(level: number) {
  if (!Number.isFinite(level) || level <= 0) {
    return '🌿'
  }
  const capped = Math.min(level, 5)
  return '🌶'.repeat(capped)
}

export default async function ResultsPage({ searchParams }: ResultsPageProps) {
  const resolvedParams =
    typeof searchParams === 'object' && searchParams && 'then' in searchParams
      ? await searchParams
      : searchParams

  const candidateTerms = collectQueryTerms(resolvedParams)
  const hasQuery = candidateTerms.length > 0

  const { recipes, ingredients } = hasQuery
    ? await findRecipesByIngredientTerms(candidateTerms)
    : { recipes: [], ingredients: [] }

  const displayIngredient =
    ingredients[0]?.name ?? candidateTerms[0] ?? '食材'
  const ingredientJa = getFirstParam(resolvedParams?.ingredientJa)
  const detectionDescription = getFirstParam(resolvedParams?.description)
  const userHints = getFirstParam(resolvedParams?.hints)
  const primaryEnglish = getFirstParam(resolvedParams?.ingredient)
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

  return (
    <div className="min-h-screen" style={{ backgroundColor: '#FBF8F3' }}>
      <header className="sticky top-0 z-10 backdrop-blur-sm" style={{ backgroundColor: '#FBF8F3E6' }}>
        <div className="max-w-6xl mx-auto px-6 py-4">
          <Link href="/" className="flex items-center gap-3 justify-center md:justify-start">
            <Image
              src="/logo-icon-only.png"
              alt="Locipe"
              width={36}
              height={36}
              className="rounded-lg"
            />
            <span className="text-2xl font-bold" style={{ color: '#E87722' }}>Locipe</span>
          </Link>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8 space-y-8">
        <div className="space-y-3 text-center md:text-left">
          <h1 className="text-3xl font-bold" style={{ color: '#2C2C2C' }}>
            {displayIngredient}のレシピ候補
          </h1>
          <p className="text-base" style={{ color: '#666' }}>
            {hasQuery
              ? '最大4件までのおすすめレシピを表示します。'
              : 'まずはトップページから食材の写真をアップロードしてください。'}
          </p>
        </div>

        {hasQuery && (
          <section
            className="rounded-2xl p-6 space-y-4"
            style={{ backgroundColor: '#FFF' }}
          >
            <div className="space-y-1">
              <p className="text-xs font-semibold tracking-wide" style={{ color: '#E87722' }}>
                検知した食材
              </p>
              <div className="flex flex-wrap items-baseline gap-3">
                <span className="text-2xl font-bold" style={{ color: '#2C2C2C' }}>
                  {displayIngredient}
                </span>
                {ingredientJa && ingredientJa !== displayIngredient && (
                  <span className="text-base" style={{ color: '#666' }}>
                    （{ingredientJa}）
                  </span>
                )}
              </div>
              {primaryEnglish && (
                <p className="text-sm" style={{ color: '#999' }}>
                  識別名: {primaryEnglish}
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
                <div className="flex items-center justify-between text-xs" style={{ color: '#999' }}>
                  <span>Geminiの確信度</span>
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
                  他に考えられる名称
                </p>
                <div className="flex flex-wrap gap-2">
                  {alternativeCandidates.map((candidate) => (
                    <span
                      key={candidate}
                      className="px-3 py-1 rounded-full text-xs"
                      style={{ backgroundColor: '#F5EFE6', color: '#5C5040' }}
                    >
                      {candidate}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {userHints && (
              <div className="pt-4 border-t" style={{ borderColor: '#F0E7DA' }}>
                <p className="text-xs font-semibold mb-1" style={{ color: '#999' }}>
                  入力したヒント
                </p>
                <p
                  className="text-sm whitespace-pre-wrap"
                  style={{ color: '#666' }}
                >
                  {userHints}
                </p>
              </div>
            )}
          </section>
        )}

        {recipes.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-lg" style={{ color: '#666' }}>
              この食材を使ったレシピはまだ登録されていません
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:gap-5 md:grid-cols-2 lg:grid-cols-4">
            {recipes.map((recipe) => (
              <Link
                key={recipe.id}
                href={`/recipes/${recipe.id}`}
                className="block group"
              >
                <article
                  className="overflow-hidden rounded-2xl transition-all group-hover:shadow-lg"
                  style={{ backgroundColor: '#FFF' }}
                >
                  <div className="relative w-full h-48 bg-gray-100">
                    {recipe.imageUrl ? (
                      <Image
                        src={recipe.imageUrl}
                        alt={recipe.name}
                        fill
                        className="object-cover"
                        sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 25vw"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-sm" style={{ color: '#999' }}>
                        画像準備中
                      </div>
                    )}
                  </div>
                  <div className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="font-bold text-base line-clamp-2" style={{ color: '#2C2C2C' }}>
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
                      {recipe.region && <span>{recipe.region}の料理</span>}
                    </div>
                  </div>
                </article>
              </Link>
            ))}
          </div>
        )}

        <div className="flex justify-center pt-4">
          <Button
            asChild
            size="lg"
            className="rounded-xl"
            style={{ backgroundColor: '#E87722', color: 'white' }}
          >
            <Link href="/">別の食材を探す</Link>
          </Button>
        </div>
      </main>
    </div>
  )
}
