import { headers } from 'next/headers'
import type { NextRequest } from 'next/server'

import { DEFAULT_LOCALE } from './recipes'
import type { SupportedLocale } from './types'

const SUPPORTED = new Set<SupportedLocale>(['en', 'ja'])

export async function resolveRequestLocale(
  request: NextRequest
): Promise<SupportedLocale> {
  const localeParam = request.nextUrl.searchParams.get('locale')
  if (localeParam && SUPPORTED.has(localeParam as SupportedLocale)) {
    return localeParam as SupportedLocale
  }

  const headerList = await headers()
  const acceptLanguage = headerList.get('accept-language') ?? ''
  if (acceptLanguage.toLowerCase().startsWith('ja')) {
    return 'ja'
  }

  return DEFAULT_LOCALE
}

export function ensureLocale(value?: string | null): SupportedLocale {
  if (value && SUPPORTED.has(value as SupportedLocale)) {
    return value as SupportedLocale
  }
  return DEFAULT_LOCALE
}
