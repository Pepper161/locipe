'use client'

import { FormEvent, Suspense, useEffect, useMemo, useState } from 'react'
import Image from 'next/image'
import { useLocale, useTranslations } from 'next-intl'
import { useSearchParams } from 'next/navigation'
import { Compass, Loader2, Search } from 'lucide-react'
import toast, { Toaster } from 'react-hot-toast'

import { LanguageSwitcher } from '@/components/language-switcher'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Link, useRouter } from '@/i18n/navigation'
import type { LocalizedRecipe } from '@/lib/types'

type ExploreIngredient = {
  id: number
  name: string
  recipeCount: number
}

type RecipesPageClientProps = {
  exploreRecipes: LocalizedRecipe[]
  exploreIngredients: ExploreIngredient[]
  exploreTotalCount: number
}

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
      <Card className="overflow-hidden rounded-[1.5rem] border-[#EEE4D8] bg-white/95 py-0 shadow-[0_10px_28px_rgba(28,25,23,0.08)] transition-transform duration-200 hover:-translate-y-0.5">
        <div className="relative h-48 w-full overflow-hidden bg-[#F3EDE3]">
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
        <CardContent className="space-y-3 px-4 py-4">
          <div className="space-y-2">
            <div className="flex items-start justify-between gap-3">
              <h3 className="line-clamp-2 text-lg font-bold text-[#1C1917]">
                {recipe.name}
              </h3>
              <Badge
                variant="outline"
                className="shrink-0 rounded-full border-[#FED7AA] bg-[#FFF7ED] px-2.5 py-1 text-[11px] font-semibold text-[#EA580C]"
              >
                {t('spice', { level: recipe.spiceLevel })}
              </Badge>
            </div>
            {recipe.description ? (
              <p className="line-clamp-2 text-sm leading-6 text-[#57534D]">
                {recipe.description}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#78716C]">
            <span>{t('servings', { count: recipe.baseServings })}</span>
            <span>•</span>
            <span>{t('ingredientsCount', { count: recipe.recipeIngredients.length })}</span>
          </div>
          <div className="text-sm font-medium text-[#C2410C]">{t('exploreOpenRecipe')}</div>
        </CardContent>
      </Card>
    </Link>
  )
}

export function RecipesPageClient({
  exploreRecipes,
  exploreIngredients,
  exploreTotalCount,
}: RecipesPageClientProps) {
  const t = useTranslations('recipesList')
  const locale = useLocale()
  const router = useRouter()
  const searchParams = useSearchParams()
  const ingredient = searchParams?.get('ingredient')?.trim() ?? ''

  const [recipes, setRecipes] = useState<LocalizedRecipe[]>([])
  const [isLoading, setIsLoading] = useState<boolean>(!!ingredient)
  const [searchTerm, setSearchTerm] = useState(ingredient)

  useEffect(() => {
    setSearchTerm(ingredient)
  }, [ingredient])

  useEffect(() => {
    if (!ingredient) {
      setRecipes([])
      setIsLoading(false)
      return
    }

    let cancelled = false

    const fetchRecipes = async () => {
      setIsLoading(true)

      try {
        const response = await fetch(
          `/api/recipes/search?ingredient=${encodeURIComponent(
            ingredient
          )}&locale=${encodeURIComponent(locale)}`
        )

        if (!response.ok) {
          throw new Error(t('toasts.fetchError'))
        }

        const data = (await response.json()) as { recipes?: LocalizedRecipe[] }

        if (cancelled) {
          return
        }

        const nextRecipes = data.recipes ?? []
        setRecipes(nextRecipes)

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
  }, [ingredient, locale, t])

  const quickIngredients = useMemo(() => exploreIngredients.slice(0, 4), [exploreIngredients])
  const formattedIngredient =
    ingredient.length > 0
      ? ingredient.charAt(0).toUpperCase() + ingredient.slice(1)
      : ''

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed = searchTerm.trim()

    if (!trimmed) {
      router.push('/recipes')
      return
    }

    router.push(`/recipes?ingredient=${encodeURIComponent(trimmed)}`)
  }

  const renderSearchResults = () => {
    if (isLoading) {
      return (
        <div className="flex min-h-[320px] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-[#E87722]" />
        </div>
      )
    }

    return recipes.length === 0 ? (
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
            <Link href="/">{t('cta')}</Link>
          </Button>
        </CardContent>
      </Card>
    ) : (
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {recipes.map((recipe) => (
          <RecipeCard key={recipe.id} recipe={recipe} />
        ))}
      </div>
    )
  }

  const renderExplore = () => (
    <div className="space-y-8">
      <section className="rounded-[2rem] border border-[#F0E7DA] bg-[linear-gradient(180deg,_rgba(255,247,237,0.98)_0%,_rgba(251,248,243,0.98)_100%)] p-5 shadow-[0_18px_48px_rgba(28,25,23,0.08)] md:p-6">
        <div className="space-y-3">
          <Badge className="rounded-full border-0 bg-[#FFE7CC] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C2410C]">
            {t('exploreBadge')}
          </Badge>
          <div className="space-y-2">
            <h2 className="text-3xl font-extrabold tracking-tight text-[#1C1917]">
              {t('exploreTitle')}
            </h2>
            <p className="max-w-2xl text-sm leading-6 text-[#57534D]">
              {t('exploreSubtitle')}
            </p>
          </div>
        </div>

        <form onSubmit={handleSearch} className="mt-5 flex flex-col gap-3 sm:flex-row">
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
            className="h-14 rounded-2xl bg-[#E87722] px-6 text-white shadow-[0_12px_30px_rgba(232,119,34,0.24)] hover:bg-[#D96A16]"
          >
            <Search className="h-4 w-4" />
            {t('exploreSearchButton')}
          </Button>
        </form>
        <p className="mt-3 text-xs leading-5 text-[#78716C]">{t('exploreSearchHint')}</p>
        <p className="text-xs leading-5 text-[#9A8F80]">{t('exploreReadOnlyNote')}</p>
      </section>

      {quickIngredients.length > 0 ? (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-xl font-bold text-[#292524]">{t('exploreQuickHeading')}</h3>
          </div>
          <div className="flex flex-wrap gap-3">
            {quickIngredients.map((item) => (
              <Button
                key={item.id}
                asChild
                variant="outline"
                className="h-11 rounded-full border-[#F1D5B8] bg-[#FFF7ED] px-4 text-[#C2410C] shadow-none hover:bg-[#FFEBD5] hover:text-[#9A3412]"
              >
                <Link href={`/recipes?ingredient=${encodeURIComponent(item.name)}`}>
                  {item.name}
                </Link>
              </Button>
            ))}
          </div>
        </section>
      ) : null}

      {exploreIngredients.length > 0 ? (
        <section className="space-y-3">
          <h3 className="text-xl font-bold text-[#292524]">{t('exploreBrowseHeading')}</h3>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
              {t('exploreRecipesCount', { count: exploreTotalCount })}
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
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {exploreRecipes.map((recipe) => (
              <RecipeCard key={recipe.id} recipe={recipe} />
            ))}
          </div>
        )}
      </section>
    </div>
  )

  return (
    <div
      className="min-h-screen"
      style={{
        background:
          'linear-gradient(180deg, #FFF8EF 0%, #FBF8F3 38%, #F5EDE2 100%)',
      }}
    >
      <Toaster
        position="top-center"
        toastOptions={{
          duration: 5000,
        }}
      />

      <header className="sticky top-0 z-10 border-b border-[#F0E7DA] bg-[#FFF8EFE6] backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 md:px-6">
          <Link href="/" className="flex items-center gap-3">
            <Image
              src="/logo-icon-only.png"
              alt="Locipe"
              width={40}
              height={40}
              className="rounded-xl shadow-sm"
            />
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#C2410C]">
                Locipe
              </p>
              <h1 className="text-lg font-bold text-[#1C1917]">
                {ingredient ? t('heading', { ingredient: formattedIngredient }) : t('exploreTitle')}
              </h1>
            </div>
          </Link>
          <Suspense fallback={null}>
            <LanguageSwitcher />
          </Suspense>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 md:px-6 md:py-8">
        <div className="space-y-6">
          <form onSubmit={handleSearch} className="rounded-[1.75rem] border border-[#F0E7DA] bg-white/80 p-3 shadow-[0_12px_30px_rgba(28,25,23,0.05)]">
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A8A29E]" />
                <Input
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  placeholder={t('exploreSearchPlaceholder')}
                  className="h-12 rounded-2xl border-[#E9DDCF] bg-white pl-11 pr-4 text-sm shadow-none focus-visible:ring-[#F3C998]"
                />
              </div>
              <Button
                type="submit"
                className="h-12 rounded-2xl bg-[#E87722] px-5 text-white hover:bg-[#D96A16]"
              >
                <Search className="h-4 w-4" />
                {t('exploreSearchButton')}
              </Button>
            </div>
          </form>
          <p className="text-xs leading-5 text-[#8A8173]">{t('exploreReadOnlyNote')}</p>

          {ingredient ? renderSearchResults() : renderExplore()}
        </div>
      </main>
    </div>
  )
}
