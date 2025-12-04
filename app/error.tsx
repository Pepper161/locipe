'use client'

import { useEffect } from 'react'
import { Button } from '@/components/ui/button'

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('App Router boundary error:', error)
  }, [error])

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#FBF8F3] px-6 py-12">
      <div className="w-full max-w-lg space-y-6 rounded-3xl bg-white/90 p-8 text-center shadow-lg">
        <div className="space-y-3">
          <p className="text-sm font-semibold uppercase tracking-wide text-[#E87722]">
            申し訳ありません
          </p>
          <h1 className="text-3xl font-bold text-[#2C2C2C]">ページを読み込めませんでした</h1>
          <p className="text-sm text-[#666]">
            一時的な不具合が発生しています。数秒待ってから再読み込みするか、下記の情報を開発チームへ共有してください。
          </p>
        </div>

        <div className="rounded-2xl bg-[#F5EFE6] p-4 text-left text-xs text-[#444]">
          <p className="break-words">
            <span className="font-semibold">メッセージ:</span> {error.message}
          </p>
          {error.digest && (
            <p className="break-words">
              <span className="font-semibold">トラッキングID:</span> {error.digest}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Button variant="secondary" onClick={() => reset()}>
            もう一度読み込む
          </Button>
          <Button onClick={() => window.location.replace('/')}>トップへ戻る</Button>
        </div>
      </div>
    </div>
  )
}
