import Image from 'next/image'
import { getTranslations } from 'next-intl/server'
import { ArrowLeft, Check, Lock, Mail } from 'lucide-react'

import { LanguageSwitcher } from '@/components/language-switcher'
import { Button } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'

const benefits = [
  { key: 'scan', icon: Check },
  { key: 'browse', icon: Check },
  { key: 'language', icon: Check },
] as const

export default async function SignInPage() {
  const t = await getTranslations('signIn')

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,_#FFF3E0_0%,_#FBF8F3_42%,_#F5F1EA_100%)] px-4 py-5 sm:px-6 sm:py-8">
      <div className="mx-auto flex min-h-[calc(100vh-2.5rem)] w-full max-w-md flex-col overflow-hidden rounded-[2rem] border border-white/70 bg-[#FBF8F3] shadow-[0_24px_80px_rgba(28,25,23,0.14)]">
        <header className="flex items-center justify-between px-5 pb-3 pt-6">
          <Button
            asChild
            variant="outline"
            size="icon"
            className="rounded-full border-[#E7E5E4] bg-white/95 text-[#44403B] shadow-sm"
          >
            <Link href="/" aria-label={t('back')}>
              <ArrowLeft className="size-4" />
            </Link>
          </Button>
          <LanguageSwitcher />
        </header>

        <section className="relative overflow-hidden rounded-b-[2rem] bg-gradient-to-br from-[#FF6900] via-[#FF8904] to-[#FFB900] px-6 pb-8 pt-6 text-white">
          <div className="absolute right-[-3rem] top-[-2.5rem] size-40 rounded-full bg-white/10" />
          <div className="absolute left-10 top-28 size-24 rounded-full bg-white/10" />
          <div className="relative space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-4">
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
                  <h1 className="text-[2rem] font-extrabold tracking-tight">
                    {t('heroTitle')}
                  </h1>
                  <p className="text-sm font-medium text-white/80">
                    {t('heroSubtitle')}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="flex flex-1 flex-col gap-6 px-6 pb-8 pt-8">
          <div className="space-y-4">
            <p className="text-sm leading-6 text-[#57534D]">{t('description')}</p>

            <ul className="space-y-3">
              {benefits.map(({ key, icon: Icon }) => (
                <li key={key} className="flex items-center gap-3 text-sm text-[#57534D]">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[#FFEDD4] text-[#FF6900]">
                    <Icon className="size-3.5" />
                  </span>
                  <span>{t(`benefits.${key}`)}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-[1.75rem] border border-[#E7E5E4] bg-white/80 p-4 shadow-[0_12px_24px_rgba(28,25,23,0.06)]">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#C2410C]">
                  {t('guestSectionLabel')}
                </p>
                <p className="mt-1 text-sm text-[#57534D]">{t('guestSectionDescription')}</p>
              </div>
            </div>
            <Button
              asChild
              className="h-14 w-full rounded-2xl bg-[#E87722] text-white shadow-[0_14px_30px_rgba(232,119,34,0.24)] hover:bg-[#D96A16]"
            >
              <Link href="/">{t('guest')}</Link>
            </Button>
            <p className="mt-3 text-center text-sm text-[#78716C]">
              {t('guestDescription')}
            </p>
          </div>

          <div className="space-y-3 rounded-[1.75rem] border border-[#E7E5E4] bg-[#F5F1EA] p-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#A16207]">
                {t('authSectionLabel')}
              </p>
              <p className="text-sm text-[#6B7280]">{t('unavailableDescription')}</p>
            </div>

            <Button
              type="button"
              disabled
              className="h-14 w-full rounded-2xl border border-[#DDD6CE] bg-white text-[#292524] opacity-100 shadow-sm hover:bg-white"
            >
              <Image src="/globe.svg" alt="" width={18} height={18} aria-hidden="true" />
              <span>{t('google')}</span>
            </Button>

            <Button
              type="button"
              disabled
              className="h-14 w-full rounded-2xl border border-[#DDD6CE] bg-white text-[#292524] opacity-100 shadow-sm hover:bg-white"
            >
              <Mail className="size-4" />
              <span>{t('email')}</span>
            </Button>

            <div className="rounded-2xl border border-[#FFD6A8] bg-[#FFF7ED] px-4 py-3 text-sm">
              <p className="flex items-center gap-2 font-semibold text-[#C2410C]">
                <Lock className="size-4" />
                <span>{t('unavailableBadge')}</span>
              </p>
              <p className="mt-1 text-[#9A3412]">{t('authSectionDescription')}</p>
            </div>
          </div>

          <p className="mt-auto text-center text-xs leading-5 text-[#A8A29E]">
            {t('terms')}
          </p>
        </section>
      </div>
    </main>
  )
}
