import type { NextConfig } from 'next'
import type { TurbopackOptions } from 'next/dist/server/config-shared'
import createNextIntlPlugin from 'next-intl/plugin'

const withNextIntl = createNextIntlPlugin('./i18n.ts')

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_DISABLE_IMAGES:
      process.env.DISABLE_IMAGES ?? process.env.NEXT_PUBLIC_DISABLE_IMAGES ?? 'false',
  },
  images: {
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 60 * 60 * 24 * 7,
    qualities: [60, 65, 70, 72, 75],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'placehold.co',
      },
      {
        protocol: 'https',
        hostname: '**.public.blob.vercel-storage.com',
      },
      {
        protocol: 'https',
        hostname: '**.supabase.co',
        pathname: '/storage/v1/object/**',
      },
      {
        protocol: 'https',
        hostname: '**.supabase.net',
        pathname: '/storage/v1/object/**',
      },
    ],
    dangerouslyAllowSVG: true,
  },
  turbopack: {},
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
