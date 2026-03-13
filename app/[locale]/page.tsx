'use client'

import { MapPin } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Toaster } from 'react-hot-toast'

import { AppShell } from '@/components/app-shell'
import { ClientErrorNotice } from '@/components/client-error-notice'
import { HomeRecentActivity } from '@/components/home-recent-activity'
import { ImageUpload } from '@/components/image-upload'
import { UploadProgress } from '@/components/upload-progress'
import { Button } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'
import { useScanFlow } from '@/lib/use-scan-flow'

export default function Home() {
  const tHome = useTranslations('home')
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
    <AppShell title={tHome('headerTitle')}>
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

      <div className="grid gap-5 xl:grid-cols-[0.82fr_1.18fr] xl:items-start">
        <div className="space-y-5">
          <section className="overflow-hidden rounded-[2rem] border border-[#F0E7DA] bg-[linear-gradient(145deg,_rgba(255,247,237,0.98)_0%,_rgba(251,248,243,0.98)_58%,_rgba(255,237,212,0.82)_100%)] p-5 shadow-[0_18px_46px_rgba(28,25,23,0.08)] md:p-6">
            <div className="space-y-5">
              <div className="space-y-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#9C7A56]">
                  {tHome('eyebrow')}
                </p>
                <h2 className="text-[2rem] font-bold leading-tight text-[#2C2C2C] md:text-[2.35rem]">
                  {tHome.rich('heroTitle', {
                    highlight: (chunks) => (
                      <span style={{ color: '#E87722' }}>{chunks}</span>
                    ),
                    br: () => <br />,
                  })}
                </h2>
                <p className="max-w-xl text-sm leading-6 text-[#6B6255] md:text-base">
                  {tHome('heroSubtitle')}
                </p>
              </div>

              <div className="flex flex-wrap gap-3">
                <Button
                  asChild
                  className="h-12 rounded-full bg-[#E87722] px-5 text-white shadow-[0_12px_30px_rgba(232,119,34,0.24)] hover:bg-[#D96A16]"
                >
                  <a href="#scan-panel">{tHome('heroPrimaryCta')}</a>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  className="h-12 rounded-full border-[#E9DDCF] bg-white/90 px-5 text-[#5C5040] hover:bg-[#FFF8EF]"
                >
                  <Link href="/recipes">{tHome('heroSecondaryCta')}</Link>
                </Button>
              </div>

              <div className="rounded-[1.5rem] border border-[#E9DDCF] bg-white/88 p-4 shadow-sm">
                <p className="text-sm font-semibold text-[#2C2C2C]">
                  {tHome('dashboardCardTitle')}
                </p>
                <p className="mt-2 text-sm leading-6 text-[#6B6255]">
                  {tHome('dashboardCardDescription')}
                </p>
              </div>
            </div>
          </section>

          <HomeRecentActivity />
        </div>

        <section
          id="scan-panel"
          className="rounded-[2rem] border border-[#F0E7DA] bg-white/88 p-4 shadow-[0_18px_48px_rgba(28,25,23,0.08)] md:p-5"
        >
          <div className="space-y-4">
            <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#9C7A56]">
                  {tHome('scanBadge')}
                </p>
                <h3 className="text-xl font-bold text-[#2C2C2C] md:text-2xl">
                  {tHome('scanSectionTitle')}
                </h3>
                <p className="max-w-2xl text-sm leading-6 text-[#6B6255]">
                  {tHome('scanSectionDescription')}
                </p>
              </div>
              <Button
                asChild
                variant="outline"
                className="h-11 rounded-full border-[#F3C998] bg-[#FFF7ED] px-4 text-[#C2410C] hover:bg-[#FFEBD5]"
              >
                <Link href="/scan">{tHome('scanRouteCta')}</Link>
              </Button>
            </div>

            <div className="rounded-[1.5rem] border border-[#E9DDCF] bg-[#FCF8F3] p-4 shadow-sm">
              <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex size-10 items-center justify-center rounded-2xl bg-white text-[#E87722] shadow-sm">
                    <MapPin className="h-4 w-4" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-[#2C2C2C]">
                      {tHome('locationCardTitle')}
                    </p>
                    <p className="text-sm leading-6 text-[#6B6255]">
                      {tHome('locationCardDescription')}
                    </p>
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
                  {isLocating
                    ? tHome('locationButtonLoading')
                    : tHome('locationButtonIdle')}
                </Button>
              </div>
              {location && (
                <div className="mt-3 space-y-1 rounded-2xl bg-white px-3 py-3 text-xs text-[#7A7266] ring-1 ring-[#EFE4D5]">
                  <p>
                    {tHome('locationSummary', {
                      latitude: location.latitude.toFixed(4),
                      longitude: location.longitude.toFixed(4),
                    })}
                  </p>
                  {isResolvingLocationLabel && <p>{tHome('locationChecking')}</p>}
                  {!isResolvingLocationLabel && locationLabel && (
                    <p>{tHome('locationArea', { area: locationLabel })}</p>
                  )}
                </div>
              )}
            </div>

            <ImageUpload onImageSelect={handleImageSelect} isLoading={isLoading} />

            {apiError && (
              <div className="rounded-[24px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 shadow-sm">
                <p className="font-semibold">{apiError.message}</p>
                {typeof apiError.status === 'number' && <p>HTTP {apiError.status}</p>}
                {apiError.requestId && <p>Request ID: {apiError.requestId}</p>}
              </div>
            )}
          </div>
        </section>
      </div>
    </AppShell>
  )
}
