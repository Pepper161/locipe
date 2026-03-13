'use client'

import { useSyncExternalStore } from 'react'

import {
  createEmptyHistoryStore,
  HISTORY_STORAGE_EVENT,
  HISTORY_STORAGE_KEY,
  readHistoryStore,
  type HistoryStoreV1,
} from '@/lib/storage/history'

function subscribeToHistoryStore(onStoreChange: () => void) {
  if (typeof window === 'undefined') {
    return () => {}
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === HISTORY_STORAGE_KEY) {
      onStoreChange()
    }
  }

  const handleCustomUpdate = () => {
    onStoreChange()
  }

  window.addEventListener('storage', handleStorage)
  window.addEventListener(HISTORY_STORAGE_EVENT, handleCustomUpdate)

  return () => {
    window.removeEventListener('storage', handleStorage)
    window.removeEventListener(HISTORY_STORAGE_EVENT, handleCustomUpdate)
  }
}

export function useHistoryStore(): HistoryStoreV1 {
  return useSyncExternalStore(
    subscribeToHistoryStore,
    readHistoryStore,
    createEmptyHistoryStore
  )
}
