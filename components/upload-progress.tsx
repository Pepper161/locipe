'use client'

import { useTranslations } from 'next-intl'
import { Progress } from '@/components/ui/progress'
import { Loader2 } from 'lucide-react'

interface UploadProgressProps {
  progress: number
  currentStep: string
  isIndeterminate?: boolean
  showDelayHint?: boolean
}

export function UploadProgress({
  progress,
  currentStep,
  isIndeterminate = false,
  showDelayHint = false,
}: UploadProgressProps) {
  const t = useTranslations('uploadProgress')

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center backdrop-blur-sm"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.5)' }}
    >
      <div 
        className="w-full max-w-md mx-4 p-8 rounded-3xl shadow-2xl space-y-6"
        style={{ backgroundColor: '#FBF8F3' }}
      >
        <div className="text-center space-y-2">
          <div className="flex justify-center mb-4">
            <div 
              className="w-20 h-20 rounded-full flex items-center justify-center"
              style={{ backgroundColor: '#F5EFE6' }}
            >
              <Loader2 className="h-10 w-10 animate-spin" style={{ color: '#E87722' }} />
            </div>
          </div>
          <h3 className="text-xl font-bold" style={{ color: '#2C2C2C' }}>
            {t(currentStep)}
          </h3>
          <p className="text-sm" style={{ color: '#666' }}>
            {isIndeterminate ? t('responseWait') : t('pleaseWait')}
          </p>
        </div>

        <div className="space-y-3">
          <div className="flex justify-between items-baseline">
            <span className="text-sm font-medium" style={{ color: '#666' }}>
              {t('progressLabel')}
            </span>
            <span className="text-3xl font-bold" style={{ color: '#E87722' }}>
              {isIndeterminate ? '...' : `${Math.round(progress)}%`}
            </span>
          </div>
          <Progress value={progress} max={100} className="h-3" />
        </div>

        <div className="text-center">
          <p className="text-xs" style={{ color: '#999' }}>
            {showDelayHint ? t('responseDelay') : t('doNotClose')}
          </p>
        </div>
      </div>
    </div>
  )
}
