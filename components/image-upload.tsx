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
      'image/*': ['.png', '.jpg', '.jpeg', '.webp']
    },
    maxFiles: 1,
    disabled: isLoading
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
    <div className="w-full max-w-2xl mx-auto space-y-4">
      {!preview ? (
        <Card
          {...getRootProps()}
          className={`border-2 border-dashed p-12 text-center cursor-pointer transition-colors ${
            isDragActive ? 'border-primary bg-primary/5' : 'border-muted-foreground/25 hover:border-primary/50'
          } ${isLoading ? 'opacity-50 cursor-not-allowed' : ''}`}
        >
          <input {...getInputProps()} />
          <Upload className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
          <p className="text-lg font-medium mb-2">
            {isDragActive ? '画像をドロップしてください' : '食材の写真をアップロード'}
          </p>
          <p className="text-sm text-muted-foreground">
            クリックして選択、またはドラッグ＆ドロップ
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          <Card className="relative overflow-hidden">
            <div className="relative w-full h-96">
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
                variant="destructive"
                size="icon"
                className="absolute top-2 right-2"
                onClick={handleReset}
              >
                <X className="h-4 w-4" />
              </Button>
            )}
          </Card>

          <div className="space-y-2">
            <label htmlFor="hints" className="text-sm font-medium">
              ヒント（任意）
            </label>
            <Input
              id="hints"
              placeholder="色、形、食感などのヒントを入力（例：緑色で細長い野菜）"
              value={hints}
              onChange={(e) => setHints(e.target.value)}
              disabled={isLoading}
            />
          </div>

          <Button
            onClick={handleSubmit}
            disabled={isLoading || !selectedFile}
            className="w-full"
            size="lg"
          >
            {isLoading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                食材を識別中...
              </>
            ) : (
              '食材を識別'
            )}
          </Button>
        </div>
      )}
    </div>
  )
}
