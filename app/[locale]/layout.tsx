import { NextIntlClientProvider } from 'next-intl'
import { getMessages } from 'next-intl/server'

type LocaleLayoutProps = {
  children: React.ReactNode
  params: {
    locale: string
  }
}

export default async function LocaleLayout({ children, params }: LocaleLayoutProps) {
  const messages = await getMessages()

  return (
    <html lang={params.locale}>
      <body className="antialiased font-sans">
        <NextIntlClientProvider locale={params.locale} messages={messages}>
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  )
}
