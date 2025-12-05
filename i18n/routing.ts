import { locales, defaultLocale } from './config'
import { defineRouting } from 'next-intl/routing'

export const routing = defineRouting({
  locales,
  defaultLocale,
  localePrefix: 'as-needed',
  localeDetection: false, // ブラウザの言語設定による自動検出を無効化
})
