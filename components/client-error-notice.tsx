'use client'

import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'

type ClientErrorInfo = {
  message: string
  stack?: string
  detail?: string
  timestamp: string
  userAgent?: string
}

export function ClientErrorNotice() {
  const [errorInfo, setErrorInfo] = useState<ClientErrorInfo | null>(null)
  const t = useTranslations('clientError')

  useEffect(() => {
    const recordError = (info: Partial<ClientErrorInfo>) => {
      const payload: ClientErrorInfo = {
        message: info.message || t('fallback'),
        stack: info.stack,
        detail: info.detail,
        timestamp: new Date().toISOString(),
        userAgent:
          info.userAgent ||
          (typeof navigator !== 'undefined' ? navigator.userAgent : undefined),
      }
      console.error('Client runtime error captured:', payload)
      setErrorInfo(payload)
    }

    const handleError = (event: ErrorEvent) => {
      recordError({
        message: event.message,
        stack: event.error?.stack,
        detail:
          typeof event.filename === 'string'
            ? `${event.filename}:${event.lineno ?? ''}:${event.colno ?? ''}`
            : undefined,
      })
    }

    const handleRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason
      recordError({
        message:
          typeof reason === 'string'
            ? reason
            : reason?.message ?? 'Unhandled promise rejection',
        stack: typeof reason === 'object' ? reason?.stack : undefined,
      })
    }

    window.addEventListener('error', handleError)
    window.addEventListener('unhandledrejection', handleRejection)

    return () => {
      window.removeEventListener('error', handleError)
      window.removeEventListener('unhandledrejection', handleRejection)
    }
  }, [t])

  if (!errorInfo) {
    return null
  }

  const handleReload = () => {
    setErrorInfo(null)
    window.location.reload()
  }

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/70 px-4 py-6">
      <div className="w-full max-w-md space-y-4 rounded-2xl bg-white/95 p-6 text-center">
        <div className="space-y-2">
          <h2 className="text-2xl font-semibold text-[#2C2C2C]">
            {t('title')}
          </h2>
          <p className="text-sm text-[#666]">{t('description')}</p>
        </div>

        <div className="space-y-2 rounded-xl bg-[#F5EFE6] p-4 text-left text-xs text-[#444]">
          <p className="break-words">
            <span className="font-semibold">{t('timestamp')}:</span> {errorInfo.timestamp}
          </p>
          {errorInfo.message && (
            <p className="break-words">
              <span className="font-semibold">{t('message')}:</span> {errorInfo.message}
            </p>
          )}
          {errorInfo.detail && (
            <p className="break-words">
              <span className="font-semibold">{t('source')}:</span> {errorInfo.detail}
            </p>
          )}
          {errorInfo.stack && (
            <p className="break-words">
              <span className="font-semibold">{t('stack')}:</span> {errorInfo.stack}
            </p>
          )}
          {errorInfo.userAgent && (
            <p className="break-words">
              <span className="font-semibold">{t('userAgent')}:</span> {errorInfo.userAgent}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Button variant="secondary" onClick={() => setErrorInfo(null)}>
            {t('dismiss')}
          </Button>
          <Button onClick={handleReload}>{t('reload')}</Button>
        </div>
      </div>
    </div>
  )
}
