import { NextIntlClientProvider } from 'next-intl'
import { getMessages } from 'next-intl/server'
import { ensureLocale } from '@/lib/request-locale'
type LocaleLayoutProps = {
  children: React.ReactNode
  params: Promise<{
    locale: string
  }>
}

export default async function LocaleLayout({ children, params }: LocaleLayoutProps) {
  const { locale: rawLocale } = await params
  const locale = ensureLocale(rawLocale)
  const messages = await getMessages({ locale })

  return (
    <html lang={locale}>
      <body className="antialiased font-sans">
        <NextIntlClientProvider locale={locale} messages={messages}>
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  )
}
