import type { NextConfig } from 'next'
import type { TurbopackOptions } from 'next/dist/server/config-shared'
import createNextIntlPlugin from 'next-intl/plugin'

const withNextIntl = createNextIntlPlugin('./i18n.ts')

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'placehold.co',
      },
      {
        protocol: 'https',
        hostname: '**.public.blob.vercel-storage.com',
      },
    ],
    dangerouslyAllowSVG: true,
  },
  turbopack: {
    root: '/Users/ray/dev/locipe',
  },
}

const finalConfig = withNextIntl(nextConfig)

// Move next-intl turbo config from experimental.turbo to turbopack for Next.js 16
const experimental = finalConfig.experimental as { turbo?: TurbopackOptions } | undefined
if (experimental?.turbo) {
  finalConfig.turbopack = {
    ...finalConfig.turbopack,
    ...experimental.turbo,
  }
  delete experimental.turbo
}

export default finalConfig
