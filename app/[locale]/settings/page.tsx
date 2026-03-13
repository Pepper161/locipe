import Image from 'next/image'
import { getTranslations } from 'next-intl/server'
import { Globe2, LogIn, UserRound } from 'lucide-react'

import { AppShell } from '@/components/app-shell'
import { LanguageSwitcher } from '@/components/language-switcher'
import { Button } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'

export default async function SettingsPage() {
  const t = await getTranslations('settingsPage')

  return (
    <AppShell title={t('title')}>
      <section className="overflow-hidden rounded-[2rem] border border-white/70 bg-[#FBF8F3] shadow-[0_24px_80px_rgba(28,25,23,0.12)]">
        <div className="relative bg-gradient-to-br from-[#FF6900] via-[#FF8904] to-[#FFB900] px-6 pb-8 pt-6 text-white">
          <div className="absolute right-[-3rem] top-[-2.5rem] size-40 rounded-full bg-white/10" />
          <div className="absolute left-10 top-28 size-24 rounded-full bg-white/10" />
          <div className="relative space-y-5">
            <div className="flex size-14 items-center justify-center rounded-2xl bg-white shadow-[0_12px_24px_rgba(0,0,0,0.16)]">
              <Image
                src="/logo-icon-only.png"
                alt="Locipe"
                width={34}
                height={34}
                className="rounded-lg"
              />
            </div>
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-white/80">
                {t('eyebrow')}
              </p>
              <h1 className="text-[2rem] font-extrabold tracking-tight">{t('title')}</h1>
              <p className="max-w-2xl text-sm leading-6 text-white/85">{t('subtitle')}</p>
            </div>
          </div>
        </div>

        <div className="grid gap-4 px-5 py-5 md:grid-cols-2 md:px-6 md:py-6">
          <section className="rounded-[1.75rem] border border-[#E7E5E4] bg-white/90 p-5 shadow-[0_12px_24px_rgba(28,25,23,0.06)]">
            <div className="mb-4 flex items-start gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-[#FFF1DC] text-[#E87722]">
                <Globe2 className="size-5" />
              </span>
              <div className="space-y-1">
                <h2 className="text-lg font-bold text-[#2C2C2C]">{t('languageTitle')}</h2>
                <p className="text-sm leading-6 text-[#57534D]">{t('languageDescription')}</p>
              </div>
            </div>
            <div className="rounded-[1.25rem] border border-[#E9DDCF] bg-[#FFF8EF] p-3">
              <LanguageSwitcher />
            </div>
          </section>

          <section className="rounded-[1.75rem] border border-[#E7E5E4] bg-white/90 p-5 shadow-[0_12px_24px_rgba(28,25,23,0.06)]">
            <div className="mb-4 flex items-start gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-[#FFF1DC] text-[#E87722]">
                <UserRound className="size-5" />
              </span>
              <div className="space-y-1">
                <h2 className="text-lg font-bold text-[#2C2C2C]">{t('guestTitle')}</h2>
                <p className="text-sm leading-6 text-[#57534D]">{t('guestDescription')}</p>
              </div>
            </div>
            <div className="rounded-[1.25rem] border border-[#F1D5B8] bg-[#FFF7ED] px-4 py-3 text-sm leading-6 text-[#9A3412]">
              {t('guestNote')}
            </div>
          </section>

          <section className="rounded-[1.75rem] border border-[#E7E5E4] bg-white/90 p-5 shadow-[0_12px_24px_rgba(28,25,23,0.06)] md:col-span-2">
            <div className="mb-4 flex items-start gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-[#FFF1DC] text-[#E87722]">
                <LogIn className="size-5" />
              </span>
              <div className="space-y-1">
                <h2 className="text-lg font-bold text-[#2C2C2C]">{t('signInTitle')}</h2>
                <p className="text-sm leading-6 text-[#57534D]">{t('signInDescription')}</p>
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="max-w-2xl text-sm leading-6 text-[#78716C]">{t('signInNote')}</p>
              <Button
                asChild
                variant="outline"
                className="h-11 rounded-full border-[#E9DDCF] bg-white px-4 text-[#5C5040] hover:bg-[#FFF8EF]"
              >
                <Link href="/signin">{t('signInCta')}</Link>
              </Button>
            </div>
          </section>
        </div>
      </section>
    </AppShell>
  )
}
