import type { RecentScanItem } from '@/lib/storage/history'

export function buildScanResultHref(item: RecentScanItem): string {
  const searchParams = new URLSearchParams()
  searchParams.set('ingredient', item.ingredientName)

  if (item.ingredientJa) {
    searchParams.set('ingredientJa', item.ingredientJa)
  }
  if (typeof item.confidence === 'number') {
    searchParams.set('confidence', item.confidence.toString())
  }
  if (typeof item.ingredientId === 'number') {
    searchParams.set('ingredientId', item.ingredientId.toString())
  }
  if (typeof item.generationRequestId === 'number') {
    searchParams.set('generationRequestId', item.generationRequestId.toString())
  }
  if (typeof item.generationPending === 'boolean') {
    searchParams.set('generationPending', item.generationPending ? '1' : '0')
  }
  if (item.hints) {
    searchParams.set('hints', item.hints)
  }

  return `/results?${searchParams.toString()}`
}
