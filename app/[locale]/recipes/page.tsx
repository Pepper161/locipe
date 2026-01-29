'use client'

import { Suspense, useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useLocale, useTranslations } from 'next-intl'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowLeft, Loader2 } from 'lucide-react'
import toast, { Toaster } from 'react-hot-toast'
import { Button } from '@/components/ui/button'
import { LanguageSwitcher } from '@/components/language-switcher'

interface RecipeSummary {
  id: number
  name: string
  description: string | null
  imageUrl: string | null
  baseServings: number
  spiceLevel: number
  region: string | null
  recipeIngredients: {
    ingredient: {
      name: string
      aliases: string[]
    }
  }[]
}

function isRemoteImage(url?: string | null) {
  return !!url && /^https?:\/\//i.test(url)
}

function RecipesContent() {
  const t = useTranslations('recipesList')
  const locale = useLocale()
  const searchParams = useSearchParams()
  const router = useRouter()
  const ingredient = searchParams?.get('ingredient')

  const [recipes, setRecipes] = useState<RecipeSummary[]>([])
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    if (!ingredient) {
      const target = locale === 'en' ? '/' : `/${locale}`
      router.push(target)
      return
    }

    const fetchRecipes = async () => {
      try {
        const response = await fetch(
          `/api/recipes/search?ingredient=${encodeURIComponent(
            ingredient
          )}&locale=${encodeURIComponent(locale)}`
        )

        if (!response.ok) {
          throw new Error(t('toasts.fetchError'))
        }

        const data = await response.json()
        setRecipes(data.recipes || [])

        if (!data.recipes || data.recipes.length === 0) {
          toast.error(t('toasts.notFound'))
        }
      } catch (error) {
        console.error('Error:', error)
        toast.error(t('toasts.genericError'))
      } finally {
        setIsLoading(false)
      }
    }

    fetchRecipes()
  }, [ingredient, locale, router, t])

  const formattedIngredient =
    ingredient && ingredient.length > 0
      ? ingredient.charAt(0).toUpperCase() + ingredient.slice(1)
      : ''

  if (isLoading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-orange-600" />
      </div>
    )
  }

  if (!ingredient) {
    return null
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center gap-4">
        <Link
          href="/"
          className="text-gray-600 transition-colors hover:text-gray-900"
        >
          <ArrowLeft className="h-6 w-6" />
        </Link>
        <div>
          <h2 className="text-3xl font-bold text-gray-900">
            {t('heading', { ingredient: formattedIngredient })}
          </h2>
          <p className="mt-1 text-gray-600">
            {t('count', { count: recipes.length })}
          </p>
        </div>
      </div>

      {recipes.length === 0 ? (
        <div className="rounded-lg border bg-white p-12 text-center">
          <p className="mb-6 text-lg text-gray-600">{t('none')}</p>
          <Button
            asChild
            className="h-12 rounded-lg px-8"
            style={{ backgroundColor: '#E87722', color: 'white' }}
          >
            <Link href="/">{t('cta')}</Link>
          </Button>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {recipes.map((recipe) => (
            <Link key={recipe.id} href={`/recipes/${recipe.id}`}>
              <div className="overflow-hidden rounded-lg border bg-white transition-shadow hover:shadow-md">
                {recipe.imageUrl && (
                  <div className="relative h-48 w-full bg-gray-100">
                    <Image
                      src={recipe.imageUrl}
                      alt={recipe.name}
                      fill
                      className="object-cover"
                      unoptimized={isRemoteImage(recipe.imageUrl)}
                    />
                  </div>
                )}
                <div className="p-4">
                  <div className="mb-2 flex items-start justify-between gap-2">
                    <h3 className="text-lg font-bold text-gray-900">
                      {recipe.name}
                    </h3>
                    <span className="shrink-0 text-sm text-gray-500">
                      {t('spice', { level: recipe.spiceLevel })}
                    </span>
                  </div>
                  {recipe.description && (
                    <p className="mb-3 line-clamp-2 text-sm text-gray-600">
                      {recipe.description}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-2 text-sm text-gray-500">
                    <span>{t('servings', { count: recipe.baseServings })}</span>
                    <span>•</span>
                    <span>
                      {t('ingredientsCount', {
                        count: recipe.recipeIngredients.length,
                      })}
                    </span>
                    {recipe.region && (
                      <>
                        <span>•</span>
                        <span>
                          {t('regionLabel', { region: recipe.region })}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

export default function RecipesPage() {
  return (
    <div className="min-h-screen" style={{ backgroundColor: '#FBF8F3' }}>
      <Toaster
        position="top-center"
        toastOptions={{
          duration: 5000,
          success: {
            duration: 5000,
            style: {
              background: '#10B981',
              color: '#fff',
              padding: '16px',
              fontSize: '16px',
              fontWeight: '500',
            },
            iconTheme: {
              primary: '#fff',
              secondary: '#10B981',
            },
          },
          error: {
            duration: 6000,
            style: {
              background: '#EF4444',
              color: '#fff',
              padding: '16px',
              fontSize: '16px',
              fontWeight: '500',
            },
            iconTheme: {
              primary: '#fff',
              secondary: '#EF4444',
            },
          },
        }}
      />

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
            <h1 className="text-2xl font-bold" style={{ color: '#E87722' }}>
              Locipe
            </h1>
          </Link>
          <LanguageSwitcher />
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-10">
        <Suspense
          fallback={
            <div className="flex min-h-[400px] items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin" style={{ color: '#E87722' }} />
            </div>
          }
        >
          <RecipesContent />
        </Suspense>
      </main>
    </div>
  )
}
