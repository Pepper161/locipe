'use client'

import { FormEvent, useEffect, useMemo, useState } from 'react'
import Image from 'next/image'
import { useLocale, useTranslations } from 'next-intl'
import { useSearchParams } from 'next/navigation'
import { Compass, Loader2, Search } from 'lucide-react'
import toast, { Toaster } from 'react-hot-toast'

import { AppShell } from '@/components/app-shell'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Link, useRouter } from '@/i18n/navigation'
import { addRecentSearch } from '@/lib/storage/history'
import type { LocalizedRecipe, SupportedLocale } from '@/lib/types'

type ExploreIngredient = {
  id: number
  name: string
  recipeCount: number
}

type RecipesPageClientProps = {
  exploreRecipes: LocalizedRecipe[]
  exploreIngredients: ExploreIngredient[]
  exploreTotalCount: number
  exploreLimit: number
}

const DISCOVERY_PAGE_SIZE = 12

function isRemoteImage(url?: string | null) {
  return !!url && /^https?:\/\//i.test(url)
}

function getIngredientInitial(name: string) {
  const trimmed = name.trim()
  if (!trimmed) return '?'
  return trimmed.charAt(0).toUpperCase()
}

function RecipeCard({ recipe }: { recipe: LocalizedRecipe }) {
  const t = useTranslations('recipesList')

  return (
    <Link href={`/recipes/${recipe.id}`}>
      <Card className="overflow-hidden rounded-[1.35rem] border-[#EEE4D8] bg-white/95 py-0 shadow-[0_10px_24px_rgba(28,25,23,0.07)] transition-transform duration-200 hover:-translate-y-0.5">
        <div className="relative h-32 w-full overflow-hidden bg-[#F3EDE3] sm:h-36 lg:h-40">
          {recipe.imageUrl ? (
            <Image
              src={recipe.imageUrl}
              alt={recipe.name}
              fill
              className="object-cover"
              unoptimized={isRemoteImage(recipe.imageUrl)}
            />
          ) : (
            <div className="flex h-full items-center justify-center bg-[radial-gradient(circle_at_top,_#FFD6A8_0%,_#F6EBDD_65%,_#EFE7DA_100%)]">
              <span className="text-sm font-semibold uppercase tracking-[0.24em] text-[#B45309]">
                Locipe
              </span>
            </div>
          )}
          {recipe.region ? (
            <div className="absolute left-3 top-3">
              <Badge className="border-0 bg-white/88 px-3 py-1 text-[11px] font-semibold text-[#7C2D12] shadow-sm">
                {t('regionLabel', { region: recipe.region })}
              </Badge>
            </div>
          ) : null}
        </div>
        <CardContent className="space-y-2.5 px-3.5 py-3.5">
          <div className="space-y-1.5">
            <div className="flex items-start justify-between gap-2">
              <h3 className="line-clamp-2 text-sm font-bold leading-5 text-[#1C1917] sm:text-base">
                {recipe.name}
              </h3>
              <Badge
                variant="outline"
                className="shrink-0 rounded-full border-[#FED7AA] bg-[#FFF7ED] px-2 py-0.5 text-[10px] font-semibold text-[#EA580C]"
              >
                {t('spice', { level: recipe.spiceLevel })}
              </Badge>
            </div>
            {recipe.description ? (
              <p className="line-clamp-2 text-xs leading-5 text-[#57534D] sm:line-clamp-1">
                {recipe.description}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#78716C]">
            <span>{t('servings', { count: recipe.baseServings })}</span>
            <span>•</span>
            <span>{t('ingredientsCount', { count: recipe.recipeIngredients.length })}</span>
          </div>
          <div className="text-xs font-medium text-[#C2410C]">{t('exploreOpenRecipe')}</div>
        </CardContent>
      </Card>
    </Link>
  )
}

export function RecipesPageClient({
  exploreRecipes,
  exploreIngredients,
  exploreTotalCount,
  exploreLimit,
}: RecipesPageClientProps) {
  const t = useTranslations('recipesList')
  const locale = useLocale() as SupportedLocale
  const router = useRouter()
  const searchParams = useSearchParams()
  const ingredient = searchParams?.get('ingredient')?.trim() ?? ''
  const currentLimit = Math.max(
    Number(searchParams?.get('limit') ?? exploreLimit) || exploreLimit,
    DISCOVERY_PAGE_SIZE
  )

  const [recipes, setRecipes] = useState<LocalizedRecipe[]>([])
  const [isLoading, setIsLoading] = useState<boolean>(!!ingredient)
  const [searchTerm, setSearchTerm] = useState(ingredient)
  const [searchTotalCount, setSearchTotalCount] = useState<number>(0)
  const [searchHasMore, setSearchHasMore] = useState(false)

  const buildRecipesHref = (nextLimit: number, nextIngredient?: string) => {
    const params = new URLSearchParams()

    if (nextIngredient && nextIngredient.trim()) {
      params.set('ingredient', nextIngredient.trim())
    }

    params.set('limit', String(nextLimit))

    return `/recipes?${params.toString()}`
  }

  // Sync local state with the URL query during render instead of in an effect.
  const [prevIngredient, setPrevIngredient] = useState(ingredient)
  if (ingredient !== prevIngredient) {
    setPrevIngredient(ingredient)
    setSearchTerm(ingredient)
    if (!ingredient) {
      setRecipes([])
      setIsLoading(false)
      setSearchTotalCount(0)
      setSearchHasMore(false)
    }
  }

  useEffect(() => {
    if (!ingredient) return

    let cancelled = false

    const fetchRecipes = async () => {
      setIsLoading(true)

      try {
        const response = await fetch(
          `/api/recipes/search?ingredient=${encodeURIComponent(
            ingredient
          )}&locale=${encodeURIComponent(locale)}&limit=${encodeURIComponent(
            String(currentLimit)
          )}`
        )

        if (!response.ok) {
          throw new Error(t('toasts.fetchError'))
        }

        const data = (await response.json()) as {
          recipes?: LocalizedRecipe[]
          totalCount?: number
          hasMore?: boolean
        }

        if (cancelled) {
          return
        }

        const nextRecipes = data.recipes ?? []
        setRecipes(nextRecipes)
        setSearchTotalCount(data.totalCount ?? nextRecipes.length)
        setSearchHasMore(Boolean(data.hasMore))

        if (nextRecipes.length === 0) {
          toast.error(t('toasts.notFound'))
        }
      } catch (error) {
        console.error('Error:', error)
        if (!cancelled) {
          toast.error(t('toasts.genericError'))
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false)
        }
      }
    }

    fetchRecipes()

    return () => {
      cancelled = true
    }
  }, [currentLimit, ingredient, locale, t])

  const quickIngredients = useMemo(() => exploreIngredients.slice(0, 6), [exploreIngredients])
  const formattedIngredient =
    ingredient.length > 0
      ? ingredient.charAt(0).toUpperCase() + ingredient.slice(1)
      : ''

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed = searchTerm.trim()

    if (!trimmed) {
      router.push(buildRecipesHref(DISCOVERY_PAGE_SIZE))
      return
    }

    addRecentSearch({
      locale,
      query: trimmed,
      normalizedQuery: trimmed.toLocaleLowerCase(locale),
      source: 'explore-search',
    })

    router.push(buildRecipesHref(DISCOVERY_PAGE_SIZE, trimmed))
  }

  const renderSearchShell = () => (
    <section className="rounded-[2rem] border border-[#F0E7DA] bg-[linear-gradient(180deg,_rgba(255,247,237,0.98)_0%,_rgba(251,248,243,0.98)_100%)] p-4 shadow-[0_18px_48px_rgba(28,25,23,0.08)] md:p-5">
      <div className="space-y-4">
        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#9C7A56]">
            {ingredient ? t('searchStateEyebrow') : t('exploreEyebrow')}
          </p>
          <h2 className="text-[1.9rem] font-extrabold tracking-tight text-[#1C1917] md:text-[2.15rem]">
            {ingredient ? t('heading', { ingredient: formattedIngredient }) : t('exploreTitle')}
          </h2>
          <p className="max-w-2xl text-sm leading-6 text-[#57534D]">
            {ingredient ? t('searchStateSubtitle') : t('exploreSubtitle')}
          </p>
        </div>

        <form onSubmit={handleSearch} className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A8A29E]" />
            <Input
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder={t('exploreSearchPlaceholder')}
              className="h-14 rounded-2xl border-[#E9DDCF] bg-white pl-11 pr-4 text-sm shadow-sm focus-visible:ring-[#F3C998]"
            />
          </div>
          <Button
            type="submit"
            className="h-14 rounded-2xl bg-[#E87722] px-5 text-white shadow-[0_12px_30px_rgba(232,119,34,0.24)] hover:bg-[#D96A16]"
          >
            <Search className="h-4 w-4" />
            {t('exploreSearchButton')}
          </Button>
        </form>

        {quickIngredients.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {quickIngredients.map((item) => (
              <Button
                key={item.id}
                asChild
                variant="outline"
                className="h-10 rounded-full border-[#F1D5B8] bg-white/90 px-4 text-[#C2410C] shadow-none hover:bg-[#FFEBD5] hover:text-[#9A3412]"
              >
                <Link href={buildRecipesHref(DISCOVERY_PAGE_SIZE, item.name)}>
                  {item.name}
                </Link>
              </Button>
            ))}
          </div>
        ) : null}

        <p className="text-xs leading-5 text-[#7C7060]">{t('exploreReadOnlyNote')}</p>
      </div>
    </section>
  )

  const renderSearchResults = () => {
    if (isLoading) {
      return (
        <div className="flex min-h-[320px] items-center justify-center rounded-[1.75rem] border border-[#F0E7DA] bg-white/80">
          <Loader2 className="h-8 w-8 animate-spin text-[#E87722]" />
        </div>
      )
    }

    if (recipes.length === 0) {
      return (
        <Card className="rounded-[1.75rem] border-[#E9DDCF] bg-white/95 py-0 shadow-[0_18px_48px_rgba(28,25,23,0.08)]">
          <CardContent className="flex flex-col items-center gap-5 px-6 py-12 text-center">
            <Compass className="h-10 w-10 text-[#E87722]" />
            <div className="space-y-2">
              <h3 className="text-lg font-bold text-[#1C1917]">{t('none')}</h3>
              <p className="text-sm leading-6 text-[#57534D]">{t('exploreSearchHint')}</p>
            </div>
            <Button
              asChild
              className="h-12 rounded-full bg-[#E87722] px-6 text-white hover:bg-[#D96A16]"
            >
              <Link href="/recipes">{t('exploreSecondaryCta')}</Link>
            </Button>
          </CardContent>
        </Card>
      )
    }

    return (
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h3 className="text-xl font-bold text-[#292524]">{t('searchResultsTitle')}</h3>
            <p className="mt-1 text-sm text-[#78716C]">
              {t('showingCount', {
                shown: recipes.length,
                total: Math.max(searchTotalCount, recipes.length),
              })}
            </p>
          </div>
          <Button
            asChild
            variant="outline"
            className="h-10 rounded-full border-[#E9DDCF] bg-white/90 px-4 text-[#5C5040] hover:bg-[#FFF8EF]"
          >
            <Link href="/recipes">{t('exploreSecondaryCta')}</Link>
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:gap-4 xl:grid-cols-4">
          {recipes.map((recipe) => (
            <RecipeCard key={recipe.id} recipe={recipe} />
          ))}
        </div>
        {searchHasMore ? (
          <div className="flex justify-center pt-2">
            <Button
              asChild
              variant="outline"
              className="h-11 rounded-full border-[#E9DDCF] bg-white px-5 text-[#5C5040] hover:bg-[#FFF8EF]"
            >
              <Link
                href={buildRecipesHref(currentLimit + DISCOVERY_PAGE_SIZE, ingredient)}
                scroll={false}
              >
                {t('loadMore')}
              </Link>
            </Button>
          </div>
        ) : null}
      </section>
    )
  }

  const renderExplore = () => (
    <div className="space-y-7">
      {exploreIngredients.length > 0 ? (
        <section className="space-y-4">
          <div className="flex items-end justify-between gap-3">
            <div>
              <h3 className="text-xl font-bold text-[#292524]">{t('exploreBrowseHeading')}</h3>
              <p className="mt-1 text-sm text-[#78716C]">{t('exploreSearchHint')}</p>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {exploreIngredients.map((item) => (
              <Link
                key={item.id}
                href={`/recipes?ingredient=${encodeURIComponent(item.name)}`}
              >
                <Card className="rounded-[1.5rem] border-[#E9DDCF] bg-white/95 py-0 shadow-[0_10px_28px_rgba(28,25,23,0.06)] transition-colors hover:border-[#F3C998]">
                  <CardContent className="flex items-center gap-4 px-4 py-4">
                    <div className="flex size-12 items-center justify-center rounded-2xl bg-[#FFF1DC] text-lg font-bold text-[#C2410C]">
                      {getIngredientInitial(item.name)}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <p className="truncate text-base font-semibold text-[#1C1917]">
                        {item.name}
                      </p>
                      <p className="text-sm text-[#78716C]">
                        {t('exploreIngredientCount', { count: item.recipeCount })}
                      </p>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <section className="space-y-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h3 className="text-xl font-bold text-[#292524]">{t('exploreRecipesHeading')}</h3>
            <p className="mt-1 text-sm text-[#78716C]">
              {t('showingCount', {
                shown: exploreRecipes.length,
                total: exploreTotalCount,
              })}
            </p>
          </div>
        </div>

        {exploreRecipes.length === 0 ? (
          <Card className="rounded-[1.75rem] border-[#E9DDCF] bg-white py-0">
            <CardContent className="px-6 py-10 text-center text-sm text-[#57534D]">
              {t('exploreEmpty')}
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:gap-4 xl:grid-cols-4">
            {exploreRecipes.map((recipe) => (
              <RecipeCard key={recipe.id} recipe={recipe} />
            ))}
          </div>
        )}
        {exploreRecipes.length < exploreTotalCount ? (
          <div className="flex justify-center pt-2">
            <Button
              asChild
              variant="outline"
              className="h-11 rounded-full border-[#E9DDCF] bg-white px-5 text-[#5C5040] hover:bg-[#FFF8EF]"
            >
              <Link
                href={buildRecipesHref(currentLimit + DISCOVERY_PAGE_SIZE)}
                scroll={false}
              >
                {t('loadMore')}
              </Link>
            </Button>
          </div>
        ) : null}
      </section>
    </div>
  )

  return (
    <AppShell title={t('exploreTitle')}>
      <Toaster
        position="top-center"
        toastOptions={{
          duration: 5000,
        }}
      />

      <div className="space-y-6">
        {renderSearchShell()}
        {ingredient ? renderSearchResults() : renderExplore()}
      </div>
    </AppShell>
  )
}
