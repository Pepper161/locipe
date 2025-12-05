'use client'

import clsx from 'clsx'
import { useLocale, useTranslations } from 'next-intl'
import { usePathname, useRouter } from '@/i18n/navigation'
import { useSearchParams } from 'next/navigation'
import { locales, type Locale } from '@/i18n/config'

export function LanguageSwitcher() {
  const locale = useLocale()
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const t = useTranslations('languageSwitcher')

  const switchLocale = (nextLocale: Locale) => {
    if (locale === nextLocale) {
      return
    }

    // Preserve query parameters
    const queryString = searchParams.toString()
    const fullPath = queryString ? `${pathname}?${queryString}` : pathname

    // Use router.replace with locale parameter for locale switching
    router.replace(fullPath, { locale: nextLocale })
  }

  return (
    <div className="flex items-center gap-1 rounded-full bg-white/80 px-2 py-1 text-xs font-medium shadow-sm">
      <span className="sr-only">{t('label')}</span>
      {locales.map((code) => (
        <button
          key={code}
          type="button"
          onClick={() => switchLocale(code)}
          className={clsx(
            'rounded-full px-2 py-1 transition-colors',
            locale === code
              ? 'bg-[#E87722] text-white'
              : 'text-[#5C5040] hover:text-[#E87722]'
          )}
          aria-pressed={locale === code}
        >
          {code === 'en' ? t('english') : t('japanese')}
        </button>
      ))}
    </div>
  )
}
