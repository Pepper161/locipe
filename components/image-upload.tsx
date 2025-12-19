'use client'

import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import Image from 'next/image'
import { useDropzone } from 'react-dropzone'
import { Upload, X, Loader2, Camera, Image as ImageIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'

interface ImageUploadProps {
  onImageSelect: (file: File, hints?: string) => void
  isLoading?: boolean
}

export function ImageUpload({ onImageSelect, isLoading = false }: ImageUploadProps) {
  const [preview, setPreview] = useState<string | null>(null)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [hints, setHints] = useState('')
  const [showPicker, setShowPicker] = useState(false)
  const [isCapturing, setIsCapturing] = useState(false)
  const [isStartingCamera, setIsStartingCamera] = useState(false)
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment')
  const t = useTranslations('imageUpload')
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const galleryInputRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    setIsCapturing(false)
  }, [])

  useEffect(() => {
    return () => {
      stopCamera()
    }
  }, [stopCamera])

  useEffect(() => {
    if (!isCapturing) return
    const video = videoRef.current
    const stream = streamRef.current
    if (!video || !stream) return

    video.srcObject = stream
    const playPromise = video.play()
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise.catch(() => {
        /* ignore autoplay rejection */
      })
    }
    video.onloadedmetadata = () => {
      if (video.paused) {
        video.play().catch(() => {
          /* ignore */
        })
      }
    }

    return () => {
      if (video) {
        video.srcObject = null
      }
    }
  }, [isCapturing])

  const handleFileSelection = useCallback((file: File) => {
    setSelectedFile(file)
    const reader = new FileReader()
    reader.onloadend = () => {
      setPreview(reader.result as string)
    }
    reader.readAsDataURL(file)
  }, [])

  const onDrop = useCallback((acceptedFiles: File[]) => {
    const file = acceptedFiles[0]
    if (file) {
      handleFileSelection(file)
    }
  }, [handleFileSelection])

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'image/*': ['.png', '.jpg', '.jpeg', '.webp'],
    },
    maxFiles: 1,
    disabled: isLoading,
    noClick: true,
    noKeyboard: true,
  })

  const handleSubmit = () => {
    if (selectedFile) {
      onImageSelect(selectedFile, hints || undefined)
    }
  }

  const handleReset = () => {
    setPreview(null)
    setSelectedFile(null)
    setHints('')
    if (cameraInputRef.current) {
      cameraInputRef.current.value = ''
    }
    if (galleryInputRef.current) {
      galleryInputRef.current.value = ''
    }
    stopCamera()
  }

  const openCameraStream = useCallback(async (constraints: MediaStreamConstraints['video']) => {
    const stream = await navigator.mediaDevices.getUserMedia({ video: constraints })
    streamRef.current = stream
    setIsCapturing(true)
  }, [])

  const startCamera = useCallback(async (preferred: 'environment' | 'user' = 'environment') => {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('camera-not-supported')
    }

    setCameraError(null)
    setIsStartingCamera(true)
    stopCamera()
    const order: Array<'environment' | 'user' | 'default'> =
      preferred === 'environment' ? ['environment', 'user', 'default'] : ['user', 'environment', 'default']

    let lastError: unknown = null
    try {
      for (const mode of order) {
        try {
          if (mode === 'default') {
            await openCameraStream(true)
          } else {
            await openCameraStream({ facingMode: { ideal: mode } })
            setFacingMode(mode)
          }
          setIsStartingCamera(false)
          return
        } catch (error) {
          lastError = error
          continue
        }
      }
    } catch {
      // handled below
    } finally {
      setIsStartingCamera(false)
    }
    throw lastError
  }, [openCameraStream, stopCamera])

  const handleCameraClick = async () => {
    if (isLoading) return
    setShowPicker(false)
    try {
      await startCamera()
    } catch {
      setCameraError(t('cameraError'))
      cameraInputRef.current?.click()
    }
  }

  const handleGalleryClick = () => {
    if (isLoading) return
    setShowPicker(false)
    galleryInputRef.current?.click()
  }

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) {
      handleFileSelection(file)
    }
  }

  const handleCapture = () => {
    const video = videoRef.current
    if (!video) return

    const canvas = document.createElement('canvas')
    const width = video.videoWidth || 1280
    const height = video.videoHeight || 720
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) return
    context.drawImage(video, 0, 0, width, height)

    canvas.toBlob((blob) => {
      if (!blob) {
        setCameraError(t('cameraError'))
        return
      }
      const file = new File([blob], 'capture.jpg', { type: 'image/jpeg' })
      handleFileSelection(file)
      stopCamera()
    }, 'image/jpeg', 0.92)
  }

  const handleCancelCapture = () => {
    stopCamera()
  }

  const handlePickFile = () => {
    stopCamera()
    cameraInputRef.current?.click()
  }

  const handleSwitchCamera = async () => {
    const nextMode = facingMode === 'environment' ? 'user' : 'environment'
    try {
      await startCamera(nextMode)
    } catch {
      setCameraError(t('cameraError'))
    }
  }

  return (
    <div className="w-full space-y-4">
      {isCapturing && !preview && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm">
          <div className="flex h-full items-center justify-center px-4">
            <div className="w-full max-w-md space-y-4 rounded-2xl bg-white p-4 shadow-lg">
              <div className="relative overflow-hidden rounded-xl bg-neutral-800">
                <video
                  ref={videoRef}
                  className="h-[320px] w-full object-cover"
                  autoPlay
                  playsInline
                  muted
                />
              </div>
              <p className="text-sm text-center text-muted-foreground">
                {isStartingCamera ? t('cameraStarting') : t('cameraHelper')}
              </p>
              {cameraError && (
                <p className="text-center text-sm text-red-600">{cameraError}</p>
              )}
              <div className="grid grid-cols-2 gap-3">
                <Button onClick={handleCapture} className="text-sm" disabled={isLoading || isStartingCamera}>
                  {t('cameraCapture')}
                </Button>
                <Button onClick={handleSwitchCamera} variant="outline" className="text-sm" disabled={isStartingCamera}>
                  {t('cameraSwitch')}
                </Button>
                <Button onClick={handlePickFile} variant="outline" className="text-sm">
                  {t('cameraFileFallback')}
                </Button>
                <Button onClick={handleCancelCapture} variant="ghost" className="text-sm">
                  {t('cameraCancel')}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showPicker && !preview && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm">
          <div className="flex h-full items-center justify-center px-4">
            <div className="w-full max-w-sm space-y-3 rounded-2xl bg-white p-4 shadow-lg">
              <p className="text-sm font-medium text-center" style={{ color: '#2C2C2C' }}>
                {t('prompt')}
              </p>
              <div className="grid grid-cols-2 gap-3">
                <Button
                  onClick={handleCameraClick}
                  disabled={isLoading}
                  className="flex items-center justify-center gap-2"
                >
                  <Camera className="h-5 w-5" />
                  {t('cameraButton')}
                </Button>
                <Button
                  onClick={handleGalleryClick}
                  variant="outline"
                  disabled={isLoading}
                  className="flex items-center justify-center gap-2"
                >
                  <ImageIcon className="h-5 w-5" />
                  {t('galleryButton')}
                </Button>
              </div>
              <Button variant="ghost" onClick={() => setShowPicker(false)} className="w-full">
                {t('cameraCancel')}
              </Button>
            </div>
          </div>
        </div>
      )}

      {!preview ? (
        <div className="space-y-4">
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleInputChange}
            className="hidden"
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            onChange={handleInputChange}
            className="hidden"
          />

          <div
            {...getRootProps()}
            onClick={(e) => {
              e.stopPropagation()
              if (!isLoading) setShowPicker(true)
            }}
            className={`rounded-2xl p-12 md:p-16 min-h-[240px] flex items-center justify-center text-center cursor-pointer transition-all ${
              isDragActive ? 'scale-[0.98]' : ''
            } ${isLoading ? 'opacity-50 cursor-not-allowed' : ''}`}
            style={{
              backgroundColor: '#F5EFE6',
              border: 'none'
            }}
          >
            <input {...getInputProps()} />
            <div className="flex flex-col items-center gap-2">
              <Upload className="h-6 w-6" style={{ color: '#8B7355' }} />
              <p className="text-xs text-muted-foreground">{t('photoHelper')}</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="relative overflow-hidden rounded-2xl" style={{ backgroundColor: '#FFF' }}>
            <div className="relative w-full h-[280px]">
              <Image
                src={preview}
                alt={t('previewAlt')}
                fill
                sizes="(max-width: 768px) 100vw, 640px"
                className="object-cover"
                unoptimized
              />
            </div>
            {!isLoading && (
              <Button
                variant="ghost"
                size="icon"
                className="absolute top-2 right-2 bg-white/90 rounded-full shadow-sm hover:bg-white"
                onClick={handleReset}
              >
                <span className="sr-only">{t('removeImage')}</span>
                <X className="h-4 w-4" style={{ color: '#666' }} />
              </Button>
            )}
          </div>

          <div className="space-y-3">
            <div>
              <label htmlFor="hints" className="text-base font-semibold block mb-1" style={{ color: '#2C2C2C' }}>
                {t('hintsLabel')}
              </label>
              <p className="text-xs" style={{ color: '#999' }}>
                {t('hintsDescription')}
              </p>
            </div>
            <textarea
              id="hints"
              placeholder={t('placeholder')}
              value={hints}
              onChange={(e) => setHints(e.target.value)}
              disabled={isLoading}
              rows={3}
              className="w-full px-4 py-3 rounded-xl border-none resize-none focus:outline-none focus:ring-2 focus:ring-orange-300"
              style={{ backgroundColor: '#F5EFE6' }}
            />
          </div>

          <Button
            onClick={handleSubmit}
            disabled={isLoading || !selectedFile}
            className="w-full h-12 text-base font-medium rounded-xl transition-all shadow-sm"
            style={{
              backgroundColor: isLoading || !selectedFile ? '#CCC' : '#E87722',
              color: 'white',
            }}
          >
            {isLoading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {t('loadingButton')}
              </>
            ) : (
              t('primaryButton')
            )}
          </Button>
        </div>
      )}
    </div>
  )
}
