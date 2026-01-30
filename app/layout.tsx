import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Locipe - Discover local recipes from unfamiliar ingredients',
  description:
    'Snap a photo of any ingredient and get authentic local recipes. Locipe helps newcomers cook with confidence.',
  icons: {
    icon: '/logo-icon-only.png',
    apple: '/logo-icon-only.png',
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return children
}
