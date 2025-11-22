'use client'

import Image from 'next/image'
import { useMemo } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Copy, X } from 'lucide-react'

type IngredientDetail = {
  name: string
  aliases: string[]
  imageUrl?: string | null
}

type IngredientDetailDialogProps = {
  ingredient: IngredientDetail | null
  open: boolean
  onClose: () => void
}

export function IngredientDetailDialog({
  ingredient,
  open,
  onClose,
}: IngredientDetailDialogProps) {
  const aliasList = useMemo(
    () => (ingredient?.aliases ?? []).filter(Boolean),
    [ingredient?.aliases]
  )

  if (!open || !ingredient) {
    return null
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(
        [ingredient.name, ...aliasList].join(', ')
      )
    } catch (error) {
      console.error('コピーに失敗しました', error)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
      <button
        type="button"
        aria-label="閉じる"
        className="absolute inset-0 bg-black/40"
        onClick={onClose}
      />
      <div
        className="relative w-full max-w-lg overflow-hidden rounded-2xl shadow-xl"
        style={{ backgroundColor: '#FFF' }}
      >
        <div className="flex items-start justify-between px-5 py-4 border-b" style={{ borderColor: '#F0F0F0' }}>
          <div>
            <p className="text-sm mb-1" style={{ color: '#999' }}>
              スーパーで探すときに使える名前
            </p>
            <h3 className="text-2xl font-bold" style={{ color: '#2C2C2C' }}>
              {ingredient.name}
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleCopy}
              className="h-9 w-9"
              title="名前をコピー"
            >
              <Copy className="h-4 w-4" style={{ color: '#666' }} />
              <span className="sr-only">別名をコピー</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onClose}
              className="h-9 w-9"
              aria-label="閉じる"
            >
              <X className="h-4 w-4" style={{ color: '#666' }} />
            </Button>
          </div>
        </div>

        <div className="space-y-4 p-5">
          {ingredient.imageUrl ? (
            <div className="relative w-full h-52 overflow-hidden rounded-xl bg-gray-100">
              <Image
                src={ingredient.imageUrl}
                alt={`${ingredient.name}の写真`}
                fill
                className="object-cover"
              />
            </div>
          ) : (
            <div
              className="flex h-52 w-full items-center justify-center rounded-xl text-sm"
              style={{ backgroundColor: '#F5EFE6', color: '#999' }}
            >
              写真は準備中です
            </div>
          )}

          <div className="space-y-2">
            <p className="text-sm" style={{ color: '#666' }}>
              店員さんに聞くときは下記の名前が伝わりやすいです。
              画像とあわせて見せるとスムーズです。
            </p>
            {aliasList.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {aliasList.map((alias) => (
                  <Badge
                    key={alias}
                    variant="secondary"
                    className="text-sm"
                    style={{ backgroundColor: '#F5EFE6', color: '#2C2C2C' }}
                  >
                    {alias}
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="text-sm" style={{ color: '#999' }}>
                別名情報はまだ登録されていません
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
