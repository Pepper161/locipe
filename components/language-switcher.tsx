'use client'

import clsx from 'clsx'
import { useLocale, useTranslations } from 'next-intl'
import { usePathname, useRouter } from 'next/navigation'
import { locales, type Locale } from '@/i18n/config'

export function LanguageSwitcher() {
  const locale = useLocale()
  const router = useRouter()
  const pathname = usePathname()
  const t = useTranslations('languageSwitcher')

  const switchLocale = (nextLocale: Locale) => {
    if (locale === nextLocale) {
      return
    }

    // Remove current locale prefix from pathname
    const pathnameWithoutLocale = pathname.replace(`/${locale}`, '') || '/'

    // Add new locale prefix (if not default 'en')
    const newPath = nextLocale === 'en'
      ? pathnameWithoutLocale
      : `/${nextLocale}${pathnameWithoutLocale}`

    router.push(newPath)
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
