import type { NextConfig } from 'next'
import createNextIntlPlugin from 'next-intl/plugin'

const withNextIntl = createNextIntlPlugin('./i18n/request.ts')

const nextConfig: NextConfig = {
  // Turbopack support for next-intl (Next.js 16 requirement)
  turbopack: {},
}

export default withNextIntl(nextConfig)
