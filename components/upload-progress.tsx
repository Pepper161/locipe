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

const STEP_INDEX: Record<string, number> = {
  uploading: 1,
  identifying: 2,
  receivingResult: 2,
  searching: 3,
}

export function UploadProgress({
  progress,
  currentStep,
  isIndeterminate = false,
  showDelayHint = false,
}: UploadProgressProps) {
  const t = useTranslations('uploadProgress')
  const step = STEP_INDEX[currentStep] ?? 1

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
          <p
            className="text-xs font-semibold uppercase tracking-[0.2em]"
            style={{ color: '#9C7A56' }}
          >
            {t('stageLabel', { current: step, total: 3 })}
          </p>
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
            {t('pleaseWait')}
          </p>
        </div>

        <div className="space-y-3">
          <div className="flex justify-between items-baseline">
            <span className="text-sm font-medium" style={{ color: '#666' }}>
              {t('progressLabel')}
            </span>
            <span className="text-3xl font-bold" style={{ color: '#E87722' }}>
              {Math.round(progress)}%
            </span>
          </div>
          <div className="relative">
            <Progress value={progress} max={100} className="h-3" />
            {isIndeterminate && (
              <div
                className="pointer-events-none absolute inset-y-0 left-0 overflow-hidden rounded-full"
                style={{ width: `${Math.round(progress)}%` }}
              >
                <div
                  className="absolute inset-y-0 left-0 w-2/5 rounded-full"
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.35)',
                    animation: 'upload-progress-slide 1.2s ease-in-out infinite',
                  }}
                />
              </div>
            )}
          </div>
          <p className="text-sm" style={{ color: '#666' }}>
            {isIndeterminate ? t('responseWait') : t('pleaseWait')}
          </p>
          {showDelayHint && (
            <p className="text-xs" style={{ color: '#9C7A56' }}>
              {t('responseDelay')}
            </p>
          )}
        </div>

        <div className="text-center">
          <p className="text-xs" style={{ color: '#999' }}>
            {t('doNotClose')}
          </p>
        </div>
      </div>
      <style jsx>{`
        @keyframes upload-progress-slide {
          0% {
            transform: translateX(-120%);
          }
          100% {
            transform: translateX(320%);
          }
        }
      `}</style>
    </div>
  )
}

