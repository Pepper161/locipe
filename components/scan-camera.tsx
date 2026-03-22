'use client'

import { useEffect, useRef, useState, type ChangeEventHandler } from 'react'
import { Camera as CameraIcon, Image as ImageIcon, Loader2 } from 'lucide-react'
import { useTranslations } from 'next-intl'

import { Link } from '@/i18n/navigation'
import { ImageUpload } from '@/components/image-upload'
import { Button } from '@/components/ui/button'

type ScanCameraProps = {
  onImageSelect: (file: File, hints?: string) => void
  isLoading: boolean
}

type CameraStatus = 'starting' | 'ready' | 'error'

export function ScanCamera({ onImageSelect, isLoading }: ScanCameraProps) {
  const tScan = useTranslations('scanPage')
  const tImageUpload = useTranslations('imageUpload')

  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [hints, setHints] = useState('')
  const [cameraStatus, setCameraStatus] = useState<CameraStatus>('starting')
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [shouldShowStartPrompt, setShouldShowStartPrompt] = useState(false)

  const [isMobile, setIsMobile] = useState(() => {
    if (typeof window === 'undefined') return false
    return window.innerWidth < 768
  })

  const startAttemptedRef = useRef(false)

  useEffect(() => {
    let cancelled = false

    async function startCamera({ triggeredByUser }: { triggeredByUser: boolean }) {
      if (typeof navigator === 'undefined') return
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraStatus('error')
        setCameraError(tScan('cameraNotSupported'))
        return
      }

      try {
        startAttemptedRef.current = true
        setCameraStatus('starting')
        setCameraError(null)

        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
          },
          audio: false,
        })

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }

        streamRef.current = stream
        const videoEl = videoRef.current
        if (videoEl) {
          videoEl.srcObject = stream
          // Avoid autoplay issues by ensuring play is attempted explicitly.
          await videoEl.play()
        }

        setCameraStatus('ready')
      } catch (e) {
        setCameraStatus('error')
        const defaultMessage = tScan('cameraPermissionError')

        // Best-effort mapping for common browser errors (keep UI in JP).
        if (e instanceof DOMException) {
          const mappedName = e.name

          // iOS/Safariなどで「ユーザー操作なし」だとブロックされるケース。
          if (!triggeredByUser) {
            if (
              mappedName === 'NotAllowedError' ||
              mappedName === 'SecurityError' ||
              mappedName === 'NotReadableError'
            ) {
              setShouldShowStartPrompt(true)
            }
          }

          if (
            mappedName === 'NotFoundError' ||
            mappedName === 'OverconstrainedError' ||
            mappedName === 'NotReadableError'
          ) {
            setCameraError(tScan('cameraNotSupported'))
            return
          }
        }

        setCameraError(defaultMessage)
      }
    }

    // Try auto-start, but keep a user-gesture fallback button.
    startCamera({ triggeredByUser: false })

    return () => {
      cancelled = true
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop())
      }
      streamRef.current = null
    }
  }, [tScan])

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => {
    // Fallback prompt if auto-start doesn't reach ready quickly.
    const timeoutId = window.setTimeout(() => {
      if (!startAttemptedRef.current) return
      if (cameraStatus !== 'ready') {
        setShouldShowStartPrompt(true)
      }
    }, 500)

    return () => {
      window.clearTimeout(timeoutId)
    }
  }, [cameraStatus])

  const triggerLibraryPicker = () => {
    fileInputRef.current?.click()
  }

  const handleLibraryPick: ChangeEventHandler<HTMLInputElement> = (e) => {
    const file = e.target.files?.[0]
    if (file) {
      onImageSelect(file, hints || undefined)
    }
    // Allow re-picking the same file.
    e.target.value = ''
  }

  const handleCapture = async () => {
    if (isLoading || cameraStatus !== 'ready') return

    const videoEl = videoRef.current
    if (!videoEl) return
    if (videoEl.videoWidth === 0 || videoEl.videoHeight === 0) return

    const canvas = document.createElement('canvas')
    canvas.width = videoEl.videoWidth
    canvas.height = videoEl.videoHeight

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height)

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(
        (b) => resolve(b),
        'image/jpeg',
        0.92,
      )
    })

    if (!blob) return

    // `useScanFlow` uses this filename to mark the scan as `source: camera`.
    const file = new File([blob], 'capture.jpg', { type: 'image/jpeg' })
    onImageSelect(file, hints || undefined)
  }

  const startCameraWithUserGesture = async () => {
    if (typeof navigator === 'undefined') return

    // Stop any existing stream before re-requesting.
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraStatus('error')
      setCameraError(tScan('cameraNotSupported'))
      setShouldShowStartPrompt(false)
      return
    }

    setShouldShowStartPrompt(false)
    setCameraStatus('starting')
    setCameraError(null)

    try {
      startAttemptedRef.current = true

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
        },
        audio: false,
      })

      streamRef.current = stream
      const videoEl = videoRef.current
      if (videoEl) {
        videoEl.srcObject = stream
        await videoEl.play()
      }

      setCameraStatus('ready')
    } catch (e) {
      setCameraStatus('error')

      const defaultMessage = tScan('cameraPermissionError')
      if (e instanceof DOMException) {
        if (
          e.name === 'NotFoundError' ||
          e.name === 'OverconstrainedError' ||
          e.name === 'NotReadableError'
        ) {
          setCameraError(tScan('cameraNotSupported'))
          return
        }
      }

      setCameraError(defaultMessage)
    }
  }

  if (cameraStatus === 'error') {
    return (
      <div className="space-y-4">
        <div className="rounded-[24px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 shadow-sm">
          <p className="font-semibold">{cameraError ?? tScan('cameraPermissionError')}</p>
        </div>
        {shouldShowStartPrompt && (
          <Button
            type="button"
            className="w-full h-12 rounded-full bg-[#E87722] px-5 text-white hover:bg-[#D96A16]"
            onClick={startCameraWithUserGesture}
            disabled={isLoading}
          >
            {tScan('cameraStartPrompt')}
          </Button>
        )}
        <ImageUpload onImageSelect={onImageSelect} isLoading={isLoading} />
      </div>
    )
  }

  if (isMobile) {
    return (
      <div className="fixed inset-0 z-40">
        <div className="relative h-full w-full overflow-hidden bg-black">
          <video
            ref={videoRef}
            playsInline
            autoPlay
            muted
            className="absolute inset-0 h-full w-full object-cover"
          />

          {/* Focus frame */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="relative h-[78%] w-[78%] mb-16">
              <div className="absolute top-0 left-0 h-9 w-9 border-t-[3px] border-l-[3px] border-white/90 rounded-tl-2xl" />
              <div className="absolute top-0 right-0 h-9 w-9 border-t-[3px] border-r-[3px] border-white/90 rounded-tr-2xl" />
              <div className="absolute bottom-0 left-0 h-9 w-9 border-b-[3px] border-l-[3px] border-white/90 rounded-bl-2xl" />
              <div className="absolute bottom-0 right-0 h-9 w-9 border-b-[3px] border-r-[3px] border-white/90 rounded-br-2xl" />
            </div>
          </div>

          {/* Back */}
          <div className="absolute left-3 top-3 z-50">
            <Link
              href="/"
              className="inline-flex h-10 items-center rounded-full border border-[#E9DDCF] bg-white/85 px-3 text-sm font-semibold text-[#5C5040] backdrop-blur"
            >
              {tScan('backToHome')}
            </Link>
          </div>

          {/* Loading overlay */}
          {cameraStatus !== 'ready' && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/20">
              <div className="flex flex-col items-center gap-3 rounded-3xl bg-[#FFF8EF]/95 px-5 py-4 text-sm text-[#5C5040] shadow">
                <div className="flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {tScan('cameraStarting')}
                </div>

                {shouldShowStartPrompt && (
                  <Button
                    type="button"
                    className="h-11 rounded-full bg-[#E87722] px-6 text-white hover:bg-[#D96A16]"
                    onClick={startCameraWithUserGesture}
                    disabled={isLoading}
                  >
                    {tScan('cameraStartPrompt')}
                  </Button>
                )}
              </div>
            </div>
          )}

          {/* Album / Capture controls */}
          <div className="absolute left-4 bottom-4 z-50">
            <Button
              type="button"
              variant="outline"
              className="rounded-full border-[#E9DDCF] bg-white/90 px-4 text-[#5C5040] hover:bg-[#FFF8EF]"
              onClick={triggerLibraryPicker}
              disabled={isLoading}
            >
              <ImageIcon className="h-4 w-4" />
              {tScan('cameraAlbumButton')}
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleLibraryPick}
            />
          </div>

          <div className="absolute right-4 bottom-4 z-50 flex flex-col items-end gap-1">
            <Button
              type="button"
              size="icon"
              className="h-14 w-14 rounded-full bg-[#E87722] text-white hover:bg-[#D96A16]"
              onClick={handleCapture}
              disabled={isLoading || cameraStatus !== 'ready'}
            >
              <CameraIcon className="h-6 w-6" />
              <span className="sr-only">{tScan('cameraCaptureButton')}</span>
            </Button>
            <span className="text-xs font-semibold text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.35)]">
              {tScan('cameraCaptureButton')}
            </span>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div
        className="relative overflow-hidden rounded-[2rem] border border-[#E9DDCF] bg-white/70"
        style={{ boxShadow: '0_18px_48px_rgba(28,25,23,0.06)' }}
      >
        <div className="relative aspect-[3/4]">
          <video
            ref={videoRef}
            playsInline
            autoPlay
            muted
            className="absolute inset-0 h-full w-full object-cover"
          />

          {/* Focus frame */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="relative h-[78%] w-[78%]">
              <div className="absolute top-0 left-0 h-9 w-9 border-t-[3px] border-l-[3px] border-white/90 rounded-tl-2xl" />
              <div className="absolute top-0 right-0 h-9 w-9 border-t-[3px] border-r-[3px] border-white/90 rounded-tr-2xl" />
              <div className="absolute bottom-0 left-0 h-9 w-9 border-b-[3px] border-l-[3px] border-white/90 rounded-bl-2xl" />
              <div className="absolute bottom-0 right-0 h-9 w-9 border-b-[3px] border-r-[3px] border-white/90 rounded-br-2xl" />
            </div>
          </div>

          {/* Loading overlay */}
          {cameraStatus !== 'ready' && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/20">
              <div className="flex flex-col items-center gap-3 rounded-3xl bg-[#FFF8EF]/95 px-5 py-4 text-sm text-[#5C5040] shadow">
                <div className="flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {tScan('cameraStarting')}
                </div>

                {shouldShowStartPrompt && (
                  <Button
                    type="button"
                    className="h-10 rounded-full bg-[#E87722] px-5 text-white hover:bg-[#D96A16]"
                    onClick={startCameraWithUserGesture}
                    disabled={isLoading}
                  >
                    {tScan('cameraStartPrompt')}
                  </Button>
                )}
              </div>
            </div>
          )}

          {/* Album / Capture controls */}
          <div className="absolute left-4 bottom-4">
            <Button
              type="button"
              variant="outline"
              className="rounded-full border-[#E9DDCF] bg-white/90 px-4 text-[#5C5040] hover:bg-[#FFF8EF]"
              onClick={triggerLibraryPicker}
              disabled={isLoading}
            >
              <ImageIcon className="h-4 w-4" />
              {tScan('cameraAlbumButton')}
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleLibraryPick}
            />
          </div>

          <div className="absolute right-4 bottom-4">
            <Button
              type="button"
              size="icon"
              className="rounded-full bg-[#E87722] text-white hover:bg-[#D96A16]"
              onClick={handleCapture}
              disabled={isLoading || cameraStatus !== 'ready'}
            >
              <CameraIcon className="h-5 w-5" />
              <span className="sr-only">{tScan('cameraCaptureButton')}</span>
            </Button>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        <div>
          <label
            htmlFor="scan-hints"
            className="text-base font-semibold block mb-1"
            style={{ color: '#2C2C2C' }}
          >
            {tImageUpload('hintsLabel')}
          </label>
          <p className="text-xs" style={{ color: '#999' }}>
            {tImageUpload('hintsDescription')}
          </p>
        </div>
        <textarea
          id="scan-hints"
          placeholder={tImageUpload('placeholder')}
          value={hints}
          onChange={(e) => setHints(e.target.value)}
          disabled={isLoading}
          rows={3}
          className="w-full px-4 py-3 rounded-xl border-none resize-none focus:outline-none focus:ring-2 focus:ring-orange-300"
          style={{ backgroundColor: '#F5EFE6' }}
        />
      </div>
    </div>
  )
}

