import { getRequestConfig } from 'next-intl/server'
import { routing } from './i18n/routing'

type AppLocale = (typeof routing.locales)[number]

export default getRequestConfig(async ({ requestLocale }) => {
  let locale = await requestLocale

  const resolved = (locale && routing.locales.includes(locale as AppLocale))
    ? locale
    : routing.defaultLocale

  return {
    locale: resolved,
    messages: (await import(`./messages/${resolved}.json`)).default,
  }
})
