import type { SupportedLocale } from '@/lib/types'

export const HISTORY_STORAGE_KEY = 'locipe:guest-history'
export const HISTORY_STORAGE_VERSION = 1
export const HISTORY_LIST_LIMIT = 20
export const HISTORY_STORAGE_EVENT = 'locipe:guest-history-updated'

export interface RecentScanItem {
  id: string
  createdAt: string
  locale: SupportedLocale
  ingredientName: string
  ingredientJa?: string | null
  ingredientId?: number | null
  generationRequestId?: number | null
  generationPending?: boolean | null
  confidence?: number | null
  hints?: string | null
  source: 'upload' | 'camera'
}

export interface RecentSearchItem {
  id: string
  createdAt: string
  locale: SupportedLocale
  query: string
  normalizedQuery: string
  source: 'explore-search' | 'results-entry'
}

export interface RecentViewedRecipeItem {
  id: string
  createdAt: string
  locale: SupportedLocale
  recipeId: number
  recipeName: string
  region?: string | null
  imageUrl?: string | null
}

export interface HistoryStoreV1 {
  version: typeof HISTORY_STORAGE_VERSION
  updatedAt: string
  recentScans: RecentScanItem[]
  recentSearches: RecentSearchItem[]
  recentViewedRecipes: RecentViewedRecipeItem[]
}

export type AddRecentScanInput = Omit<RecentScanItem, 'id' | 'createdAt'>
export type AddRecentSearchInput = Omit<RecentSearchItem, 'id' | 'createdAt'>
export type AddRecentViewedRecipeInput = Omit<
  RecentViewedRecipeItem,
  'id' | 'createdAt'
>

const EMPTY_HISTORY_STORE: HistoryStoreV1 = {
  version: HISTORY_STORAGE_VERSION,
  updatedAt: '1970-01-01T00:00:00.000Z',
  recentScans: [],
  recentSearches: [],
  recentViewedRecipes: [],
}

let cachedHistoryRaw: string | null = null
let cachedHistoryStore: HistoryStoreV1 = EMPTY_HISTORY_STORE

function getNowIso(): string {
  return new Date().toISOString()
}

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}:${crypto.randomUUID()}`
  }

  return `${prefix}:${Date.now()}:${Math.random().toString(36).slice(2, 10)}`
}

function canUseLocalStorage(): boolean {
  return (
    typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
  )
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isSupportedLocale(value: unknown): value is SupportedLocale {
  return value === 'en' || value === 'ja'
}

function sanitizeOptionalString(value: unknown): string | null | undefined {
  if (value === undefined) {
    return undefined
  }

  if (value === null) {
    return null
  }

  return typeof value === 'string' ? value : undefined
}

function sanitizeOptionalNumber(value: unknown): number | null | undefined {
  if (value === undefined) {
    return undefined
  }

  if (value === null) {
    return null
  }

  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function sanitizeOptionalBoolean(value: unknown): boolean | null | undefined {
  if (value === undefined) {
    return undefined
  }

  if (value === null) {
    return null
  }

  return typeof value === 'boolean' ? value : undefined
}

function sanitizeRecentScanItem(value: unknown): RecentScanItem | null {
  if (!isRecord(value)) {
    return null
  }

  if (
    typeof value.id !== 'string' ||
    typeof value.createdAt !== 'string' ||
    !isSupportedLocale(value.locale) ||
    typeof value.ingredientName !== 'string' ||
    (value.source !== 'upload' && value.source !== 'camera')
  ) {
    return null
  }

  return {
    id: value.id,
    createdAt: value.createdAt,
    locale: value.locale,
    ingredientName: value.ingredientName,
    ingredientJa: sanitizeOptionalString(value.ingredientJa),
    ingredientId: sanitizeOptionalNumber(value.ingredientId),
    generationRequestId: sanitizeOptionalNumber(value.generationRequestId),
    generationPending: sanitizeOptionalBoolean(value.generationPending),
    confidence: sanitizeOptionalNumber(value.confidence),
    hints: sanitizeOptionalString(value.hints),
    source: value.source,
  }
}

function sanitizeRecentSearchItem(value: unknown): RecentSearchItem | null {
  if (!isRecord(value)) {
    return null
  }

  if (
    typeof value.id !== 'string' ||
    typeof value.createdAt !== 'string' ||
    !isSupportedLocale(value.locale) ||
    typeof value.query !== 'string' ||
    typeof value.normalizedQuery !== 'string' ||
    (value.source !== 'explore-search' && value.source !== 'results-entry')
  ) {
    return null
  }

  return {
    id: value.id,
    createdAt: value.createdAt,
    locale: value.locale,
    query: value.query,
    normalizedQuery: value.normalizedQuery,
    source: value.source,
  }
}

function sanitizeRecentViewedRecipeItem(
  value: unknown
): RecentViewedRecipeItem | null {
  if (!isRecord(value)) {
    return null
  }

  if (
    typeof value.id !== 'string' ||
    typeof value.createdAt !== 'string' ||
    !isSupportedLocale(value.locale) ||
    typeof value.recipeId !== 'number' ||
    !Number.isFinite(value.recipeId) ||
    typeof value.recipeName !== 'string'
  ) {
    return null
  }

  return {
    id: value.id,
    createdAt: value.createdAt,
    locale: value.locale,
    recipeId: value.recipeId,
    recipeName: value.recipeName,
    region: sanitizeOptionalString(value.region),
    imageUrl: sanitizeOptionalString(value.imageUrl),
  }
}

function sanitizeHistoryStore(value: unknown): HistoryStoreV1 {
  const emptyStore = EMPTY_HISTORY_STORE

  if (!isRecord(value) || value.version !== HISTORY_STORAGE_VERSION) {
    return emptyStore
  }

  const updatedAt =
    typeof value.updatedAt === 'string' ? value.updatedAt : emptyStore.updatedAt

  const recentScans = Array.isArray(value.recentScans)
    ? value.recentScans
        .map(sanitizeRecentScanItem)
        .filter((item): item is RecentScanItem => item !== null)
        .slice(0, HISTORY_LIST_LIMIT)
    : []

  const recentSearches = Array.isArray(value.recentSearches)
    ? value.recentSearches
        .map(sanitizeRecentSearchItem)
        .filter((item): item is RecentSearchItem => item !== null)
        .slice(0, HISTORY_LIST_LIMIT)
    : []

  const recentViewedRecipes = Array.isArray(value.recentViewedRecipes)
    ? value.recentViewedRecipes
        .map(sanitizeRecentViewedRecipeItem)
        .filter((item): item is RecentViewedRecipeItem => item !== null)
        .slice(0, HISTORY_LIST_LIMIT)
    : []

  return {
    version: HISTORY_STORAGE_VERSION,
    updatedAt,
    recentScans,
    recentSearches,
    recentViewedRecipes,
  }
}

function buildScanKey(item: AddRecentScanInput | RecentScanItem): string {
  if (typeof item.ingredientId === 'number' && Number.isFinite(item.ingredientId)) {
    return `ingredient:${item.ingredientId}:${item.source}`
  }

  return `ingredient-name:${item.locale}:${item.source}:${item.ingredientName.trim().toLowerCase()}`
}

function buildSearchKey(item: AddRecentSearchInput | RecentSearchItem): string {
  return `search:${item.locale}:${item.source}:${item.normalizedQuery}`
}

function buildViewedRecipeKey(
  item: AddRecentViewedRecipeInput | RecentViewedRecipeItem
): string {
  return `recipe:${item.recipeId}`
}

function upsertRecentItem<T>(
  items: T[],
  nextItem: T,
  keyFor: (item: T) => string
): T[] {
  const nextKey = keyFor(nextItem)
  const deduped = items.filter((item) => keyFor(item) !== nextKey)

  return [nextItem, ...deduped].slice(0, HISTORY_LIST_LIMIT)
}

function saveHistoryStore(store: HistoryStoreV1): void {
  if (!canUseLocalStorage()) {
    return
  }

  const raw = JSON.stringify(store)
  cachedHistoryRaw = raw
  cachedHistoryStore = store
  window.localStorage.setItem(HISTORY_STORAGE_KEY, raw)
  window.dispatchEvent(new CustomEvent(HISTORY_STORAGE_EVENT))
}

export function createEmptyHistoryStore(): HistoryStoreV1 {
  return EMPTY_HISTORY_STORE
}

export function readHistoryStore(): HistoryStoreV1 {
  if (!canUseLocalStorage()) {
    return EMPTY_HISTORY_STORE
  }

  const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY)

  if (!raw) {
    cachedHistoryRaw = null
    cachedHistoryStore = EMPTY_HISTORY_STORE
    return EMPTY_HISTORY_STORE
  }

  if (raw === cachedHistoryRaw) {
    return cachedHistoryStore
  }

  try {
    const parsedStore = sanitizeHistoryStore(JSON.parse(raw))
    cachedHistoryRaw = raw
    cachedHistoryStore = parsedStore
    return parsedStore
  } catch {
    cachedHistoryRaw = null
    cachedHistoryStore = EMPTY_HISTORY_STORE
    return EMPTY_HISTORY_STORE
  }
}

export function writeHistoryStore(store: HistoryStoreV1): HistoryStoreV1 {
  const normalizedStore = sanitizeHistoryStore({
    ...store,
    version: HISTORY_STORAGE_VERSION,
    updatedAt: getNowIso(),
  })

  saveHistoryStore(normalizedStore)

  return normalizedStore
}

export function clearHistoryStore(): HistoryStoreV1 {
  const emptyStore = EMPTY_HISTORY_STORE
  cachedHistoryRaw = null
  cachedHistoryStore = emptyStore

  if (canUseLocalStorage()) {
    window.localStorage.removeItem(HISTORY_STORAGE_KEY)
    window.dispatchEvent(new CustomEvent(HISTORY_STORAGE_EVENT))
  }

  return emptyStore
}

export function addRecentScan(input: AddRecentScanInput): HistoryStoreV1 {
  const currentStore = readHistoryStore()
  const nextItem: RecentScanItem = {
    ...input,
    id: createId('scan'),
    createdAt: getNowIso(),
  }

  return writeHistoryStore({
    ...currentStore,
    recentScans: upsertRecentItem(
      currentStore.recentScans,
      nextItem,
      buildScanKey
    ),
  })
}

export function addRecentSearch(input: AddRecentSearchInput): HistoryStoreV1 {
  const currentStore = readHistoryStore()
  const nextItem: RecentSearchItem = {
    ...input,
    id: createId('search'),
    createdAt: getNowIso(),
  }

  return writeHistoryStore({
    ...currentStore,
    recentSearches: upsertRecentItem(
      currentStore.recentSearches,
      nextItem,
      buildSearchKey
    ),
  })
}

export function addRecentViewedRecipe(
  input: AddRecentViewedRecipeInput
): HistoryStoreV1 {
  const currentStore = readHistoryStore()
  const nextItem: RecentViewedRecipeItem = {
    ...input,
    id: createId('recipe'),
    createdAt: getNowIso(),
  }

  return writeHistoryStore({
    ...currentStore,
    recentViewedRecipes: upsertRecentItem(
      currentStore.recentViewedRecipes,
      nextItem,
      buildViewedRecipeKey
    ),
  })
}
