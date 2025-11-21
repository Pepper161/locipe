'use client'

import { useCallback, useState } from 'react'
import Image from 'next/image'
import { useDropzone } from 'react-dropzone'
import { Upload, X, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'

interface ImageUploadProps {
  onImageSelect: (file: File, hints?: string) => void
  isLoading?: boolean
}

export function ImageUpload({ onImageSelect, isLoading = false }: ImageUploadProps) {
  const [preview, setPreview] = useState<string | null>(null)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [hints, setHints] = useState('')

  const onDrop = useCallback((acceptedFiles: File[]) => {
    const file = acceptedFiles[0]
    if (file) {
      setSelectedFile(file)
      const reader = new FileReader()
      reader.onloadend = () => {
        setPreview(reader.result as string)
      }
      reader.readAsDataURL(file)
    }
  }, [])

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
  }

  return (
    <div className="w-full space-y-5">
      {!preview ? (
        <div
          {...getRootProps()}
          className={`border-2 border-dashed rounded-lg p-12 text-center cursor-pointer transition-colors ${
            isDragActive
              ? 'border-gray-400 bg-gray-50'
              : 'border-gray-300 hover:border-gray-400'
          } ${isLoading ? 'opacity-50 cursor-not-allowed' : ''}`}
        >
          <input {...getInputProps()} />
          <Upload className="mx-auto h-12 w-12 text-gray-400 mb-4" />
          <p className="text-lg font-medium text-gray-900 mb-1">
            {isDragActive ? '画像をドロップしてください' : '食材の写真をアップロード'}
          </p>
          <p className="text-sm text-gray-500">クリックして選択、またはドラッグ＆ドロップ</p>
        </Card>
      ) : (
        <div className="space-y-5">
          <Card className="relative overflow-hidden border rounded-lg">
            <div className="relative w-full h-[400px] bg-gray-50">
              <Image
                src={preview}
                alt="アップロード画像"
                fill
                sizes="(max-width: 768px) 100vw, 640px"
                className="object-contain"
                unoptimized
              />
            </div>
            {!isLoading && (
              <Button
                variant="ghost"
                size="icon"
                className="absolute top-3 right-3 bg-white rounded-full shadow hover:bg-gray-100 text-gray-700"
                onClick={handleReset}
              >
                <X className="h-4 w-4 text-gray-700" />
              </button>
            )}
          </div>

          <div className="space-y-2">
            <label htmlFor="hints" className="text-sm font-medium text-gray-900">
              補足情報（任意）
            </label>
            <Input
              id="hints"
              placeholder="例：細長くて緑色、ネバネバしている"
              value={hints}
              onChange={(e) => setHints(e.target.value)}
              disabled={isLoading}
              className="h-11 rounded-lg"
            />
          </div>

          <Button
            onClick={handleSubmit}
            disabled={isLoading || !selectedFile}
            className="w-full h-12 text-base font-semibold rounded-lg transition-all"
            style={{
              backgroundColor: isLoading || !selectedFile ? undefined : '#E87722',
              color: 'white',
            }}
          >
            {isLoading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                食材を識別中...
              </>
            ) : (
              '食材を識別する'
            )}
          </Button>
        </div>
      )}
    </div>
  )
}
