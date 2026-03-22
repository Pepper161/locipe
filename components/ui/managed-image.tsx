'use client'

import { useMemo, useState, type ReactNode } from 'react'
import Image, { type ImageProps } from 'next/image'

import {
  areImagesDisabled,
  isRemoteImageUrl,
  optimizeImageUrl,
} from '@/lib/image-delivery'

type ManagedImageProps = Omit<ImageProps, 'src' | 'alt'> & {
  src?: string | null
  alt: string
  fallback: ReactNode
  targetWidth?: number
  targetQuality?: number
}

export function ManagedImage({
  src,
  alt,
  fallback,
  targetWidth,
  targetQuality,
  quality,
  loading,
  ...props
}: ManagedImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)

  const resolvedSrc = useMemo(() => {
    if (areImagesDisabled()) {
      return null
    }

    return optimizeImageUrl(src, {
      width: targetWidth,
      quality: targetQuality,
    })
  }, [src, targetQuality, targetWidth])

  const hasFailed = !!resolvedSrc && failedSrc === resolvedSrc
  const bypassOptimizer =
    process.env.NODE_ENV !== 'production' && isRemoteImageUrl(resolvedSrc)

  if (!resolvedSrc || hasFailed) {
    return <>{fallback}</>
  }

  return (
    <Image
      {...props}
      src={resolvedSrc}
      alt={alt}
      quality={quality ?? targetQuality}
      loading={loading ?? 'lazy'}
      unoptimized={bypassOptimizer}
      onError={() => setFailedSrc(resolvedSrc)}
    />
  )
}
