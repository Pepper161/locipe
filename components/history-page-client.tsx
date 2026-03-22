'use client'

import { History, ScanLine, Search } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'

import { AppShell } from '@/components/app-shell'
import { ManagedImage } from '@/components/ui/managed-image'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Link } from '@/i18n/navigation'
import { buildScanResultHref } from '@/lib/storage/history-links'
import { useHistoryStore } from '@/lib/storage/use-history-store'
import type {
  HistoryStoreV1,
  RecentScanItem,
  RecentSearchItem,
  RecentViewedRecipeItem,
} from '@/lib/storage/history'
import type { SupportedLocale } from '@/lib/types'

function formatTimestamp(value: string, locale: SupportedLocale): string {
  try {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(value))
  } catch {
    return value
  }
}

function EmptyState() {
  const t = useTranslations('historyPage')

  return (
    <Card className="rounded-[2rem] border-[#E9DDCF] bg-white/92 py-0 shadow-[0_18px_48px_rgba(28,25,23,0.08)]">
      <CardContent className="flex flex-col items-center gap-5 px-6 py-12 text-center">
        <div className="flex size-16 items-center justify-center rounded-3xl bg-[#FFF1DC] text-[#E87722]">
          <History className="h-8 w-8" />
        </div>
        <div className="space-y-2">
          <h2 className="text-xl font-bold text-[#1C1917]">{t('emptyTitle')}</h2>
          <p className="max-w-md text-sm leading-6 text-[#57534D]">
            {t('emptyDescription')}
          </p>
        </div>
        <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <Button
            asChild
            className="h-12 rounded-full bg-[#E87722] px-6 text-white hover:bg-[#D96A16]"
          >
            <Link href="/scan">{t('emptyScanCta')}</Link>
          </Button>
          <Button
            asChild
            variant="outline"
            className="h-12 rounded-full border-[#E9DDCF] bg-white px-6 text-[#5C5040] hover:bg-[#FFF8EF]"
          >
            <Link href="/recipes">{t('emptyExploreCta')}</Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

function SectionHeader({
  title,
  description,
  badge,
}: {
  title: string
  description: string
  badge: string
}) {
  return (
    <div className="space-y-2">
      <Badge className="rounded-full border-0 bg-[#FFE7CC] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C2410C]">
        {badge}
      </Badge>
      <div className="space-y-1">
        <h2 className="text-xl font-bold text-[#1C1917]">{title}</h2>
        <p className="text-sm leading-6 text-[#57534D]">{description}</p>
      </div>
    </div>
  )
}

function RecentScanCard({
  item,
  locale,
}: {
  item: RecentScanItem
  locale: SupportedLocale
}) {
  const t = useTranslations('historyPage')

  return (
    <Link href={buildScanResultHref(item)}>
      <Card className="rounded-[1.5rem] border-[#E9DDCF] bg-white/95 py-0 shadow-[0_10px_28px_rgba(28,25,23,0.06)] transition-colors hover:border-[#F3C998]">
        <CardContent className="space-y-3 px-4 py-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="text-base font-semibold text-[#1C1917]">{item.ingredientName}</p>
              {item.ingredientJa && item.ingredientJa !== item.ingredientName ? (
                <p className="text-sm text-[#78716C]">{item.ingredientJa}</p>
              ) : null}
            </div>
            <Badge
              variant="outline"
              className="rounded-full border-[#FED7AA] bg-[#FFF7ED] px-2.5 py-1 text-[11px] font-semibold text-[#EA580C]"
            >
              {item.source === 'camera' ? t('scanSourceCamera') : t('scanSourceUpload')}
            </Badge>
          </div>
          {item.hints ? (
            <p className="line-clamp-2 text-sm leading-6 text-[#57534D]">{item.hints}</p>
          ) : null}
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#78716C]">
            <span>{formatTimestamp(item.createdAt, locale)}</span>
            {typeof item.confidence === 'number' ? (
              <>
                <span>•</span>
                <span>{t('confidenceValue', { percent: Math.round(item.confidence * 100) })}</span>
              </>
            ) : null}
          </div>
        </CardContent>
      </Card>
    </Link>
  )
}

function RecentSearchCard({
  item,
  locale,
}: {
  item: RecentSearchItem
  locale: SupportedLocale
}) {
  const t = useTranslations('historyPage')

  return (
    <Link href={`/recipes?ingredient=${encodeURIComponent(item.query)}`}>
      <Card className="rounded-[1.5rem] border-[#E9DDCF] bg-white/95 py-0 shadow-[0_10px_28px_rgba(28,25,23,0.06)] transition-colors hover:border-[#F3C998]">
        <CardContent className="space-y-3 px-4 py-4">
          <div className="space-y-1">
            <p className="text-base font-semibold text-[#1C1917]">{item.query}</p>
            <p className="text-xs text-[#8A8173]">{formatTimestamp(item.createdAt, locale)}</p>
          </div>
          <p className="text-sm leading-6 text-[#57534D]">{t('searchCardDescription')}</p>
        </CardContent>
      </Card>
    </Link>
  )
}

function RecentRecipeCard({
  item,
  locale,
}: {
  item: RecentViewedRecipeItem
  locale: SupportedLocale
}) {
  const t = useTranslations('historyPage')
  return (
    <Link href={`/recipes/${item.recipeId}`}>
      <Card className="overflow-hidden rounded-[1.5rem] border-[#E9DDCF] bg-white/95 py-0 shadow-[0_10px_28px_rgba(28,25,23,0.08)] transition-colors hover:border-[#F3C998]">
        <div className="relative h-40 w-full overflow-hidden bg-[#F3EDE3]">
          {item.imageUrl ? (
            <ManagedImage
              src={item.imageUrl}
              alt={item.recipeName}
              fill
              className="object-cover"
              sizes="(max-width: 768px) 100vw, 33vw"
              targetWidth={320}
              targetQuality={65}
              fallback={
                <div className="flex h-full items-center justify-center bg-[radial-gradient(circle_at_top,_#FFD6A8_0%,_#F6EBDD_65%,_#EFE7DA_100%)]">
                  <span className="text-sm font-semibold uppercase tracking-[0.24em] text-[#B45309]">
                    Locipe
                  </span>
                </div>
              }
            />
          ) : (
            <div className="flex h-full items-center justify-center bg-[radial-gradient(circle_at_top,_#FFD6A8_0%,_#F6EBDD_65%,_#EFE7DA_100%)]">
              <span className="text-sm font-semibold uppercase tracking-[0.24em] text-[#B45309]">
                Locipe
              </span>
            </div>
          )}
        </div>
        <CardContent className="space-y-3 px-4 py-4">
          <div className="space-y-1">
            <p className="line-clamp-2 text-base font-semibold text-[#1C1917]">
              {item.recipeName}
            </p>
            {item.region ? (
              <p className="text-sm text-[#78716C]">{t('recipeRegion', { region: item.region })}</p>
            ) : null}
          </div>
          <p className="text-xs text-[#8A8173]">{formatTimestamp(item.createdAt, locale)}</p>
        </CardContent>
      </Card>
    </Link>
  )
}

export function HistoryPageClient() {
  const t = useTranslations('historyPage')
  const locale = useLocale() as SupportedLocale
  const historyStore: HistoryStoreV1 = useHistoryStore()

  const sections = {
    recentScans: historyStore.recentScans as RecentScanItem[],
    recentSearches: historyStore.recentSearches as RecentSearchItem[],
    recentViewedRecipes: historyStore.recentViewedRecipes as RecentViewedRecipeItem[],
  }

  const hasItems =
    sections.recentScans.length > 0 ||
    sections.recentSearches.length > 0 ||
    sections.recentViewedRecipes.length > 0

  return (
    <AppShell title={t('title')}>
      <div className="space-y-8">
        <section className="rounded-[2rem] border border-[#F0E7DA] bg-[linear-gradient(180deg,_rgba(255,247,237,0.98)_0%,_rgba(251,248,243,0.98)_100%)] p-5 shadow-[0_18px_48px_rgba(28,25,23,0.08)] md:p-6">
          <div className="space-y-3">
            <Badge className="rounded-full border-0 bg-[#FFE7CC] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C2410C]">
              {t('localOnlyBadge')}
            </Badge>
            <div className="space-y-2">
              <h2 className="text-3xl font-extrabold tracking-tight text-[#1C1917]">
                {t('heroTitle')}
              </h2>
              <p className="max-w-3xl text-sm leading-6 text-[#57534D]">
                {t('heroSubtitle')}
              </p>
            </div>
            <div className="rounded-[1.5rem] border border-[#F1D5B8] bg-[#FFF7ED] px-4 py-4 text-sm leading-6 text-[#7C2D12]">
              <p>{t('localOnlyDescription')}</p>
              <p className="mt-2 text-xs text-[#9A3412]">{t('savedClarification')}</p>
            </div>
          </div>
        </section>

        {!hasItems ? (
          <EmptyState />
        ) : (
          <div className="space-y-8">
            <section className="space-y-4">
              <SectionHeader
                badge={t('scanBadge')}
                title={t('scansTitle')}
                description={t('scansDescription')}
              />
              {sections.recentScans.length === 0 ? (
                <Card className="rounded-[1.75rem] border-[#E9DDCF] bg-white py-0">
                  <CardContent className="px-6 py-8 text-sm text-[#57534D]">
                    {t('scansEmpty')}
                  </CardContent>
                </Card>
              ) : (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {sections.recentScans.map((item) => (
                    <RecentScanCard key={item.id} item={item} locale={locale} />
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-4">
              <SectionHeader
                badge={t('searchBadge')}
                title={t('searchesTitle')}
                description={t('searchesDescription')}
              />
              {sections.recentSearches.length === 0 ? (
                <Card className="rounded-[1.75rem] border-[#E9DDCF] bg-white py-0">
                  <CardContent className="px-6 py-8 text-sm text-[#57534D]">
                    {t('searchesEmpty')}
                  </CardContent>
                </Card>
              ) : (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {sections.recentSearches.map((item) => (
                    <RecentSearchCard key={item.id} item={item} locale={locale} />
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-4">
              <SectionHeader
                badge={t('recipesBadge')}
                title={t('recipesTitle')}
                description={t('recipesDescription')}
              />
              {sections.recentViewedRecipes.length === 0 ? (
                <Card className="rounded-[1.75rem] border-[#E9DDCF] bg-white py-0">
                  <CardContent className="px-6 py-8 text-sm text-[#57534D]">
                    {t('recipesEmpty')}
                  </CardContent>
                </Card>
              ) : (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {sections.recentViewedRecipes.map((item) => (
                    <RecentRecipeCard key={item.id} item={item} locale={locale} />
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        <section className="rounded-[1.75rem] border border-[#F0E7DA] bg-white/80 p-4 shadow-[0_12px_30px_rgba(28,25,23,0.05)]">
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button
              asChild
              className="h-12 rounded-2xl bg-[#E87722] px-5 text-white hover:bg-[#D96A16]"
            >
              <Link href="/scan">
                <ScanLine className="h-4 w-4" />
                {t('scanCta')}
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              className="h-12 rounded-2xl border-[#E9DDCF] bg-white px-5 text-[#5C5040] hover:bg-[#FFF8EF]"
            >
              <Link href="/recipes">
                <Search className="h-4 w-4" />
                {t('exploreCta')}
              </Link>
            </Button>
          </div>
        </section>
      </div>
    </AppShell>
  )
}
