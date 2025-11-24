import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Locipe - 見慣れない食材からローカルレシピを発見',
  description:
    '食材の写真を撮るだけで、その土地の伝統的な料理レシピを提案します。海外在住者のためのローカルフードガイド。',
  openGraph: {
    title: 'Locipe - 見慣れない食材からローカルレシピを発見',
    description:
      '食材の写真を撮るだけで、その土地の伝統的な料理レシピを提案します。海外在住者のためのローカルフードガイド。',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Locipe - 見慣れない食材からローカルレシピを発見',
    description:
      '食材の写真を撮るだけで、その土地の伝統的な料理レシピを提案します。海外在住者のためのローカルフードガイド。',
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="ja">
      <body className="antialiased font-sans">
        {children}
      </body>
    </html>
  )
}
