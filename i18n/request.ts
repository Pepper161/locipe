import { getRequestConfig } from 'next-intl/server'
import { routing } from './routing'

type AppLocale = (typeof routing.locales)[number]

export default getRequestConfig(async ({ locale }) => {
  const resolved = routing.locales.includes(locale as AppLocale)
    ? locale
    : routing.defaultLocale

  return {
    locale: resolved,
    messages: (await import(`../messages/${resolved}.json`)).default,
  }
})
