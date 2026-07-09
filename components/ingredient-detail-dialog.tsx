'use client'

import { Copy, X } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Badge } from '@/components/ui/badge'
import { ManagedImage } from '@/components/ui/managed-image'
import { Button } from '@/components/ui/button'
import { areImagesDisabled } from '@/lib/image-delivery'

type IngredientDetail = {
  id: number
  name: string
  aliases: string[]
  imageUrl?: string | null
  imageStatus?: string | null
  imageError?: string | null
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
  if (!open || !ingredient) {
    return null
  }

  return (
    <IngredientDetailDialogBody
      key={ingredient.id}
      ingredient={ingredient}
      onClose={onClose}
    />
  )
}

function IngredientDetailDialogBody({
  ingredient,
  onClose,
}: {
  ingredient: IngredientDetail
  onClose: () => void
}) {
  const t = useTranslations('ingredientDialog')
  const imageUrl = ingredient.imageUrl ?? null
  const aliasList = (ingredient.aliases ?? []).filter(Boolean)
  const imagesDisabled = areImagesDisabled()

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(
        [ingredient.name, ...aliasList].join(', ')
      )
    } catch {
      console.error('Failed to copy ingredient names')
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
      <button
        type="button"
        aria-label={t('closeAria')}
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
              {t('subtitle')}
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
              title={t('copyButton')}
            >
              <Copy className="h-4 w-4" style={{ color: '#666' }} />
              <span className="sr-only">{t('copyButton')}</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onClose}
              className="h-9 w-9"
              aria-label={t('closeAria')}
            >
              <X className="h-4 w-4" style={{ color: '#666' }} />
            </Button>
          </div>
        </div>

        <div className="space-y-4 p-5">
          {imageUrl && !imagesDisabled ? (
            <div className="relative w-full h-52 overflow-hidden rounded-xl bg-gray-100">
              <ManagedImage
                src={imageUrl}
                alt={t('imageAlt', { name: ingredient.name })}
                fill
                className="object-cover"
                sizes="(max-width: 768px) 100vw, 512px"
                targetWidth={512}
                targetQuality={72}
                fallback={
                  <div
                    className="flex h-52 w-full items-center justify-center rounded-xl text-sm"
                    style={{ backgroundColor: '#F5EFE6', color: '#999' }}
                  >
                    {t('imagePlaceholder')}
                  </div>
                }
              />
            </div>
          ) : (
            <div
              className="flex h-52 w-full items-center justify-center rounded-xl text-sm"
              style={{ backgroundColor: '#F5EFE6', color: '#999' }}
            >
              {t('imagePlaceholder')}
            </div>
          )}
          <div className="space-y-2">
            <p className="text-sm" style={{ color: '#666' }}>
              {t('helper')}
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
                {t('aliasesMissing')}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
