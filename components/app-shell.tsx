'use client'

import type { ReactNode } from 'react'
import Image from 'next/image'
import { Compass, History, House, ScanLine, Settings2 } from 'lucide-react'
import { useTranslations } from 'next-intl'

import { LanguageSwitcher } from '@/components/language-switcher'
import { Link, usePathname } from '@/i18n/navigation'
import { cn } from '@/lib/utils'

type AppShellProps = {
  children: ReactNode
  title: string
  mainClassName?: string
}

type NavItem = {
  href: '/' | '/recipes' | '/scan' | '/history' | '/settings'
  icon: typeof House
  key: 'home' | 'explore' | 'scan' | 'history' | 'settings'
}

const navItems: NavItem[] = [
  { href: '/', icon: House, key: 'home' },
  { href: '/recipes', icon: Compass, key: 'explore' },
  { href: '/scan', icon: ScanLine, key: 'scan' },
  { href: '/history', icon: History, key: 'history' },
  { href: '/settings', icon: Settings2, key: 'settings' },
]

function isActivePath(pathname: string, href: NavItem['href']) {
  if (href === '/') {
    return pathname === '/'
  }

  return pathname === href || pathname.startsWith(`${href}/`)
}

export function AppShell({ children, title, mainClassName }: AppShellProps) {
  const t = useTranslations('appNav')
  const pathname = usePathname()

  return (
    <div
      className="min-h-screen"
      style={{
        background:
          'linear-gradient(180deg, #FFF8EF 0%, #FBF8F3 38%, #F5EDE2 100%)',
      }}
    >
      <header className="sticky top-0 z-30 border-b border-[#F0E7DA] bg-[#FFF8EFE6] backdrop-blur-sm">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 md:hidden">
          <Link href="/" className="flex items-center gap-3">
            <Image
              src="/logo-icon-only.png"
              alt="Locipe"
              width={34}
              height={34}
              className="rounded-xl shadow-sm"
            />
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#C2410C]">
                Locipe
              </p>
              <h1 className="text-sm font-semibold text-[#1C1917]">{title}</h1>
            </div>
          </Link>
          <LanguageSwitcher />
        </div>

        <div className="mx-auto hidden max-w-5xl items-center justify-between gap-6 px-6 py-4 md:flex">
          <Link href="/" className="flex items-center gap-3">
            <Image
              src="/logo-icon-only.png"
              alt="Locipe"
              width={38}
              height={38}
              className="rounded-xl shadow-sm"
            />
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#C2410C]">
                Locipe
              </p>
              <p className="text-base font-semibold text-[#1C1917]">{title}</p>
            </div>
          </Link>

          <nav className="flex items-center gap-2 rounded-full border border-[#E9DDCF] bg-white/88 p-1 shadow-sm">
            {navItems.map((item) => {
              const active = isActivePath(pathname, item.href)
              const Icon = item.icon

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors',
                    active
                      ? 'bg-[#FFF1DC] text-[#C2410C]'
                      : 'text-[#6B6255] hover:bg-[#FFF8EF]'
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {t(item.key)}
                </Link>
              )
            })}
          </nav>

          <LanguageSwitcher />
        </div>
      </header>

      <main
        className={cn(
          'mx-auto w-full max-w-5xl px-4 pb-28 pt-4 md:px-6 md:pb-10 md:pt-6',
          mainClassName
        )}
      >
        {children}
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E9DDCF] bg-[#FFF8EFE6] backdrop-blur-sm md:hidden">
        <div className="mx-auto flex max-w-md items-end justify-between px-2 pb-[calc(env(safe-area-inset-bottom)+0.6rem)] pt-2">
          {navItems.map((item) => {
            const active = isActivePath(pathname, item.href)
            const Icon = item.icon
            const isScan = item.href === '/scan'

            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex min-w-[64px] flex-col items-center gap-1 rounded-2xl px-2 py-1 text-[11px] font-medium transition-colors',
                  isScan ? 'translate-y-[-10px]' : '',
                  active && !isScan ? 'text-[#FF6900]' : 'text-[#8A8173]'
                )}
                aria-current={active ? 'page' : undefined}
              >
                {isScan ? (
                  <>
                    <span className="flex size-14 items-center justify-center rounded-full bg-[#FF6900] text-white shadow-[0_12px_24px_rgba(255,105,0,0.24)]">
                      <Icon className="h-6 w-6" />
                    </span>
                    <span className="text-[#8A8173]">{t(item.key)}</span>
                  </>
                ) : (
                  <>
                    <span
                      className={cn(
                        'flex size-9 items-center justify-center rounded-full',
                        active ? 'bg-[#FFF1DC] text-[#FF6900]' : 'text-[#A8A29E]'
                      )}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <span>{t(item.key)}</span>
                  </>
                )}
              </Link>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
