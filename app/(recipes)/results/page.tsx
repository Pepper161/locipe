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
    <div className="min-h-screen bg-gradient-to-b from-orange-50/60 to-white">
      <header className="bg-white border-b sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center gap-3">
          <Link href="/" className="flex items-center gap-3">
            <Image
              src="/logo-icon-only.png"
              alt="Locipe"
              width={40}
              height={40}
              className="rounded-lg"
            />
            <span className="text-2xl font-bold text-orange-600">Locipe</span>
          </Link>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-10 space-y-10">
        <div className="space-y-2">
          <p className="text-sm text-gray-500">
            検索キーワード: {hasQuery ? candidateTerms.join(', ') : '未指定'}
          </p>
          <h1 className="text-3xl font-bold text-gray-900">
            {displayIngredient}のレシピ候補
          </h1>
          <p className="text-gray-600">
            {hasQuery
              ? '最大4件までのおすすめレシピを表示します。'
              : 'まずはトップページから食材の写真をアップロードしてください。'}
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
          {cards.map((recipe, index) =>
            recipe ? (
              <Link
                key={recipe.id}
                href={`/recipes/${recipe.id}`}
                className="group block h-full"
              >
                <article className="h-full overflow-hidden rounded-2xl border bg-white shadow-sm transition-all duration-200 group-hover:-translate-y-1 group-hover:shadow-md">
                  <div className="relative h-44 w-full bg-gray-100">
                    {recipe.imageUrl ? (
                      <Image
                        src={recipe.imageUrl}
                        alt={recipe.name}
                        fill
                        className="object-cover"
                        sizes="(max-width: 1024px) 50vw, 25vw"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-sm text-gray-500">
                        画像準備中
                      </div>
                    )}
                  </div>
                  <div className="space-y-4 p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs uppercase tracking-wide text-orange-500">
                          {recipe.region ? `${recipe.region}の料理` : 'ローカルレシピ'}
                        </p>
                        <h2 className="line-clamp-2 text-lg font-semibold text-gray-900">
                          {recipe.name}
                        </h2>
                      </div>
                      <span className="text-base font-semibold text-orange-600">
                        {renderSpiceIcons(recipe.spiceLevel)}
                        <span className="sr-only">辛さレベル {recipe.spiceLevel}</span>
                      </span>
                    </div>
                    {recipe.description && (
                      <p className="text-sm text-gray-600 line-clamp-2">
                        {recipe.description}
                      </p>
                    )}
                    <div className="text-xs text-gray-500">
                      <span>{recipe.baseServings}人前</span>
                      <span className="mx-2">•</span>
                      <span>{recipe.recipeIngredients.length}種類の材料</span>
                    </div>
                    <div className="flex items-center justify-between text-sm font-medium text-orange-600">
                      <span>レシピを見る</span>
                      <span aria-hidden="true">→</span>
                    </div>
                  </div>
                </article>
              </Link>
            ) : (
              <div
                key={`placeholder-${index}`}
                className="flex h-full flex-col items-center justify-center rounded-2xl border border-dashed bg-white/60 p-6 text-center text-sm text-gray-500"
              >
                <p className="text-base font-semibold text-gray-700">
                  レシピを準備中
                </p>
                <p className="mt-2 text-sm">
                  データが登録され次第ここに表示されます。
                </p>
              </div>
            )
          )}
        </div>

        <div className="flex justify-center">
          <Button asChild size="lg">
            <Link href="/">別の食材で検索する</Link>
          </Button>
        </div>
      </main>
    </div>
  )
}
