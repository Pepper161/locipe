'use client'

import { Camera, MapPin } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Toaster } from 'react-hot-toast'

import { AppShell } from '@/components/app-shell'
import { ClientErrorNotice } from '@/components/client-error-notice'
import { UploadProgress } from '@/components/upload-progress'
import { Button } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'
import { useScanFlow } from '@/lib/use-scan-flow'
import { ScanCamera } from '@/components/scan-camera'

export default function ScanPage() {
  const t = useTranslations('scanPage')
  const {
    apiError,
    currentStep,
    handleImageSelect,
    handleUseLocation,
    isLoading,
    isLocating,
    isResolvingLocationLabel,
    isWaitingForIdentifyResponse,
    location,
    locationLabel,
    showIdentifyDelayHint,
    uploadProgress,
  } = useScanFlow()

  return (
    <AppShell title={t('title')}>
      <ClientErrorNotice />
      <Toaster
        position="top-center"
        toastOptions={{
          duration: 5000,
          success: {
            duration: 5000,
            style: {
              background: '#10B981',
              color: '#fff',
              padding: '16px',
              fontSize: '16px',
              fontWeight: '500',
            },
            iconTheme: {
              primary: '#fff',
              secondary: '#10B981',
            },
          },
          error: {
            duration: 6000,
            style: {
              background: '#EF4444',
              color: '#fff',
              padding: '16px',
              fontSize: '16px',
              fontWeight: '500',
            },
            iconTheme: {
              primary: '#fff',
              secondary: '#EF4444',
            },
          },
        }}
      />

      {isLoading && (
        <UploadProgress
          progress={uploadProgress}
          currentStep={currentStep}
          isIndeterminate={isWaitingForIdentifyResponse}
          showDelayHint={showIdentifyDelayHint}
        />
      )}

      <div className="grid gap-5 xl:grid-cols-[0.9fr_1.1fr]">
        <div className="space-y-4 order-2 xl:order-1">
          <section className="overflow-hidden rounded-[2rem] border border-[#F0E7DA] bg-[linear-gradient(135deg,_rgba(255,247,237,0.98)_0%,_rgba(251,248,243,0.98)_55%,_rgba(255,237,212,0.9)_100%)] p-5 shadow-[0_20px_48px_rgba(28,25,23,0.08)] md:p-6">
            <div className="space-y-4">
              <div className="flex size-12 items-center justify-center rounded-2xl bg-[#FFF1DC] text-[#E87722]">
                <Camera className="h-6 w-6" />
              </div>
              <div className="space-y-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#9C7A56]">
                  {t('eyebrow')}
                </p>
                <h2 className="text-[2rem] font-bold leading-tight text-[#2C2C2C] md:text-[2.2rem]">
                  {t('title')}
                </h2>
                <p className="max-w-xl text-sm leading-6 text-[#6B6255] md:text-base">
                  {t('subtitle')}
                </p>
              </div>
              <Button
                asChild
                variant="outline"
                className="h-11 rounded-full border-[#E9DDCF] bg-white/90 px-4 text-[#5C5040] hover:bg-[#FFF8EF]"
              >
                <Link href="/recipes">{t('browseRecipes')}</Link>
              </Button>
            </div>
          </section>

          <section className="rounded-[1.75rem] border border-[#E9DDCF] bg-white/88 p-4 shadow-sm">
            <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex size-10 items-center justify-center rounded-2xl bg-[#FFF1DC] text-[#E87722]">
                  <MapPin className="h-4 w-4" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[#2C2C2C]">{t('locationTitle')}</p>
                  <p className="text-sm leading-6 text-[#6B6255]">{t('locationDescription')}</p>
                </div>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleUseLocation}
                disabled={isLocating}
                className="inline-flex items-center gap-2 rounded-full border border-[#E9DDCF] bg-white px-4 text-sm text-[#666] hover:bg-[#FFF8EF]"
              >
                <MapPin className="h-4 w-4" />
                {isLocating ? t('locationButtonLoading') : t('locationButtonIdle')}
              </Button>
            </div>
            {location && (
              <div className="mt-3 space-y-1 rounded-2xl bg-[#F8F3EC] px-3 py-3 text-xs text-[#7A7266]">
                <p>
                  {t('locationSummary', {
                    latitude: location.latitude.toFixed(4),
                    longitude: location.longitude.toFixed(4),
                  })}
                </p>
                {isResolvingLocationLabel && <p>{t('locationChecking')}</p>}
                {!isResolvingLocationLabel && locationLabel && (
                  <p>{t('locationArea', { area: locationLabel })}</p>
                )}
              </div>
            )}
          </section>
        </div>

        <section className="order-1 rounded-[2rem] border border-[#F0E7DA] bg-white/88 p-4 shadow-[0_18px_48px_rgba(28,25,23,0.08)] md:p-5 xl:order-2">
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#9C7A56]">
              {t('scanSectionEyebrow')}
            </p>
            <h3 className="text-xl font-bold text-[#2C2C2C] md:text-2xl">
              {t('scanSectionTitle')}
            </h3>
            <p className="max-w-2xl text-sm leading-6 text-[#6B6255]">
              {t('scanSectionDescription')}
            </p>
          </div>

          <div className="mt-5">
            <ScanCamera onImageSelect={handleImageSelect} isLoading={isLoading} />
          </div>

          {apiError && (
            <div className="mt-4 rounded-[24px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 shadow-sm">
              <p className="font-semibold">{apiError.message}</p>
              {typeof apiError.status === 'number' && <p>HTTP {apiError.status}</p>}
              {apiError.requestId && <p>Request ID: {apiError.requestId}</p>}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  )
}
