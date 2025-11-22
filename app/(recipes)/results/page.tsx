import Image from 'next/image'
import Link from 'next/link'

import { Button } from '@/components/ui/button'
import { findRecipesByIngredientTerms } from '@/lib/ingredients'

type ResultsPageProps = {
  searchParams?: Record<string, string | string[] | undefined>
}

const CARD_COUNT = 4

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

function collectQueryTerms(params: ResultsPageProps['searchParams']): string[] {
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
  const candidateTerms = collectQueryTerms(searchParams)
  const hasQuery = candidateTerms.length > 0

  const { recipes, ingredients } = hasQuery
    ? await findRecipesByIngredientTerms(candidateTerms)
    : { recipes: [], ingredients: [] }

  const cards = Array.from({ length: CARD_COUNT }, (_, index) => recipes[index] ?? null)
  const displayIngredient =
    ingredients[0]?.name ?? candidateTerms[0] ?? '食材'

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

        <div className="grid gap-4 sm:gap-5 md:grid-cols-2 lg:grid-cols-4">
          {cards.map((recipe, index) =>
            recipe ? (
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
            ) : (
              <div
                key={`placeholder-${index}`}
                className="flex items-center justify-center rounded-2xl border border-dashed p-8 text-center"
                style={{ backgroundColor: '#FFF', borderColor: '#E0D5C7' }}
              >
                <p className="text-sm" style={{ color: '#999' }}>
                  レシピを準備中
                </p>
              </div>
            )
          )}
        </div>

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
