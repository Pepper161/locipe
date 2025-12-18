'use client'

import { useCallback, useRef, useState, type ChangeEvent } from 'react'
import Image from 'next/image'
import { useDropzone } from 'react-dropzone'
import { Upload, X, Loader2 } from 'lucide-react'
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
  const t = useTranslations('imageUpload')
  const fileInputRef = useRef<HTMLInputElement>(null)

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
    // Clear input value to allow re-selecting the same file
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const handleUploadClick = () => {
    fileInputRef.current?.click()
  }

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) {
      handleFileSelection(file)
    }
  }

  return (
    <div className="w-full space-y-4">
      {!preview ? (
        <div>
          {/* Hidden file input with camera support */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleInputChange}
            className="hidden"
          />

          {/* Single upload area that supports click, drag & drop */}
          <div
            {...getRootProps()}
            onClick={(e) => {
              e.stopPropagation()
              handleUploadClick()
            }}
            className={`rounded-2xl p-16 text-center cursor-pointer transition-all ${
              isDragActive ? 'scale-[0.98]' : ''
            } ${isLoading ? 'opacity-50 cursor-not-allowed' : ''}`}
            style={{
              backgroundColor: '#F5EFE6',
              border: 'none'
            }}
          >
            <input {...getInputProps()} style={{ display: 'none' }} />
            <div className="flex flex-col items-center gap-3">
              <div className="w-16 h-16 rounded-full flex items-center justify-center" style={{ backgroundColor: '#E0D5C7' }}>
                <Upload className="h-8 w-8" style={{ color: '#8B7355' }} />
              </div>
              <div className="space-y-1">
                <p className="text-base font-medium" style={{ color: '#E87722' }}>
                  {t('prompt')}
                </p>
                <p className="text-xs text-muted-foreground">{t('photoHelper')}</p>
              </div>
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
