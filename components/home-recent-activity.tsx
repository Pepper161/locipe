'use client'

import { BookOpenText, History, ScanLine, Search } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'

import { Badge } from '@/components/ui/badge'
import { ManagedImage } from '@/components/ui/managed-image'
import { Link } from '@/i18n/navigation'
import { buildScanResultHref } from '@/lib/storage/history-links'
import { useHistoryStore } from '@/lib/storage/use-history-store'
import type {
  RecentScanItem,
  RecentSearchItem,
  RecentViewedRecipeItem,
} from '@/lib/storage/history'
import type { SupportedLocale } from '@/lib/types'

type ActivityItem =
  | { type: 'scan'; createdAt: string; href: string; title: string; meta: string }
  | { type: 'search'; createdAt: string; href: string; title: string; meta: string }
  | {
      type: 'recipe'
      createdAt: string
      href: string
      title: string
      meta: string
      imageUrl?: string | null
    }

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

function mapScan(item: RecentScanItem, locale: SupportedLocale): ActivityItem {
  return {
    type: 'scan',
    createdAt: item.createdAt,
    href: buildScanResultHref(item),
    title: item.ingredientName,
    meta: formatTimestamp(item.createdAt, locale),
  }
}

function mapSearch(item: RecentSearchItem, locale: SupportedLocale): ActivityItem {
  return {
    type: 'search',
    createdAt: item.createdAt,
    href: `/recipes?ingredient=${encodeURIComponent(item.query)}`,
    title: item.query,
    meta: formatTimestamp(item.createdAt, locale),
  }
}

function mapRecipe(
  item: RecentViewedRecipeItem,
  locale: SupportedLocale
): ActivityItem {
  return {
    type: 'recipe',
    createdAt: item.createdAt,
    href: `/recipes/${item.recipeId}`,
    title: item.recipeName,
    meta: item.region ?? formatTimestamp(item.createdAt, locale),
    imageUrl: item.imageUrl,
  }
}

export function HomeRecentActivity() {
  const t = useTranslations('home')
  const locale = useLocale() as SupportedLocale
  const historyStore = useHistoryStore()

  const activityItems = [
    ...historyStore.recentScans.map((item) => mapScan(item, locale)),
    ...historyStore.recentSearches.map((item) => mapSearch(item, locale)),
    ...historyStore.recentViewedRecipes.map((item) => mapRecipe(item, locale)),
  ]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 3)

  const activityMetaLabel =
    activityItems.length === 1
      ? t('recentActivitySingle')
      : t('recentActivityCount', { count: activityItems.length })

  return (
    <section className="rounded-[1.75rem] border border-[#E9DDCF] bg-white/88 p-4 shadow-[0_14px_34px_rgba(28,25,23,0.06)]">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-2">
          <Badge className="rounded-full border-0 bg-[#FFE7CC] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C2410C]">
            {t('recentActivityBadge')}
          </Badge>
          <div className="space-y-1">
            <h3 className="text-lg font-bold text-[#1C1917]">{t('recentActivityTitle')}</h3>
            <p className="text-sm leading-6 text-[#6B6255]">{t('recentActivityDescription')}</p>
          </div>
        </div>
        <Link href="/history" className="text-sm font-semibold text-[#C2410C]">
          {t('recentActivityViewAll')}
        </Link>
      </div>

      <p className="mt-3 text-xs text-[#8A8173]">{activityMetaLabel}</p>

      {activityItems.length === 0 ? (
        <div className="mt-4 rounded-[1.5rem] border border-dashed border-[#E9DDCF] bg-[#FCF8F3] px-4 py-5 text-sm leading-6 text-[#6B6255]">
          {t('recentActivityEmpty')}
        </div>
      ) : (
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {activityItems.map((item) => {
            const icon =
              item.type === 'scan' ? (
                <ScanLine className="h-4 w-4" />
              ) : item.type === 'search' ? (
                <Search className="h-4 w-4" />
              ) : (
                <BookOpenText className="h-4 w-4" />
              )

            const badgeText =
              item.type === 'scan'
                ? t('recentActivityScan')
                : item.type === 'search'
                  ? t('recentActivitySearch')
                  : t('recentActivityRecipe')

            return (
              <Link
                key={`${item.type}:${item.href}`}
                href={item.href}
                className="rounded-[1.4rem] border border-[#E9DDCF] bg-[#FCF8F3] px-4 py-4 transition-colors hover:border-[#F3C998] hover:bg-white"
              >
                <div className="flex items-start justify-between gap-3">
                  {item.type === 'recipe' && item.imageUrl ? (
                    <div className="relative size-12 overflow-hidden rounded-2xl bg-[#F3EDE3] shadow-sm">
                      <ManagedImage
                        src={item.imageUrl}
                        alt={item.title}
                        fill
                        className="object-cover"
                        sizes="48px"
                        targetWidth={96}
                        targetQuality={60}
                        fallback={
                          <div className="flex size-full items-center justify-center rounded-2xl bg-white text-[#E87722] shadow-sm">
                            {icon}
                          </div>
                        }
                      />
                    </div>
                  ) : (
                    <div className="flex size-9 items-center justify-center rounded-2xl bg-white text-[#E87722] shadow-sm">
                      {icon}
                    </div>
                  )}
                  <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#9C7A56]">
                    {badgeText}
                  </span>
                </div>
                <div className="mt-4 space-y-1">
                  <p className="line-clamp-2 text-sm font-semibold text-[#1C1917]">
                    {item.title}
                  </p>
                  <p className="text-xs text-[#8A8173]">{item.meta}</p>
                </div>
              </Link>
            )
          })}
        </div>
      )}

      <div className="mt-4 flex items-center gap-2 rounded-full bg-[#FFF7ED] px-3 py-2 text-xs text-[#9A3412]">
        <History className="h-3.5 w-3.5" />
        <span>{t('recentActivityLocalOnly')}</span>
      </div>
    </section>
  )
}
