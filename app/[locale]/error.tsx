'use client'

import { useEffect } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const t = useTranslations('errorPage')
  const locale = useLocale()

  useEffect(() => {
    console.error('App Router boundary error:', error)
  }, [error])

  const handleGoHome = () => {
    const target = locale === 'en' ? '/' : `/${locale}`
    window.location.replace(target)
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#FBF8F3] px-6 py-12">
      <div className="w-full max-w-lg space-y-6 rounded-3xl bg-white/90 p-8 text-center shadow-lg">
        <div className="space-y-3">
          <p className="text-sm font-semibold uppercase tracking-wide text-[#E87722]">
            {t('eyebrow')}
          </p>
          <h1 className="text-3xl font-bold text-[#2C2C2C]">{t('title')}</h1>
          <p className="text-sm text-[#666]">{t('description')}</p>
        </div>

        <div className="rounded-2xl bg-[#F5EFE6] p-4 text-left text-xs text-[#444]">
          <p className="break-words">
            <span className="font-semibold">{t('messageLabel')}:</span> {error.message}
          </p>
          {error.digest && (
            <p className="break-words">
              <span className="font-semibold">{t('trackingLabel')}:</span> {error.digest}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Button variant="secondary" onClick={() => reset()}>
            {t('retry')}
          </Button>
          <Button onClick={handleGoHome}>{t('home')}</Button>
        </div>
      </div>
    </div>
  )
}
