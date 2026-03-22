import { prisma } from '@/lib/prisma'
import {
  localizeRecipeSummaries,
  recipeSummarySelect,
  type LocalizedRecipeSummary,
} from '@/lib/recipe-summary'
import type { SupportedLocale } from '@/lib/types'

type Cursor = {
  createdAt: string
  id: number
}

type GetRecipeResultsPageParams = {
  generationRequestId: number
  ingredientId?: number | null
  limit?: number
  cursor?: string | null
  locale: SupportedLocale
}

type RecipeResultsPage = {
  recipes: LocalizedRecipeSummary[]
  nextCursor: string | null
  currentCount: number
  targetCount: number
  isGenerating: boolean
}

const DEFAULT_TARGET_COUNT = 4
const MAX_RESULTS_LIMIT = 6

export function decodeRecipeResultsCursor(value?: string | null): Cursor | null {
  if (!value) return null

  try {
    const parsed = JSON.parse(Buffer.from(value, 'base64').toString('utf8')) as Cursor

    if (!parsed?.createdAt || !Number.isFinite(parsed?.id)) {
      return null
    }

    return parsed
  } catch {
    return null
  }
}

export function encodeRecipeResultsCursor(cursor: Cursor) {
  return Buffer.from(JSON.stringify(cursor)).toString('base64')
}

export function clampRecipeResultsLimit(limit?: number | null) {
  const parsed = Number(limit ?? DEFAULT_TARGET_COUNT)
  if (!Number.isFinite(parsed)) {
    return DEFAULT_TARGET_COUNT
  }

  return Math.min(Math.max(Math.trunc(parsed), 1), MAX_RESULTS_LIMIT)
}

export async function getRecipeResultsPage({
  generationRequestId,
  ingredientId,
  limit,
  cursor,
  locale,
}: GetRecipeResultsPageParams): Promise<RecipeResultsPage> {
  const resolvedLimit = clampRecipeResultsLimit(limit)
  const decodedCursor = decodeRecipeResultsCursor(cursor)

  const whereCursor = decodedCursor
    ? {
        OR: [
          { createdAt: { lt: new Date(decodedCursor.createdAt) } },
          {
            createdAt: new Date(decodedCursor.createdAt),
            id: { lt: decodedCursor.id },
          },
        ],
      }
    : undefined

  const whereConditions = [
    { generationRequestId },
    ...(Number.isFinite(ingredientId)
      ? [
          { recipeIngredients: { some: { ingredientId: ingredientId as number } } },
          { generationIngredientId: ingredientId as number },
        ]
      : []),
  ]

  const [recipes, count] = await prisma.$transaction([
    prisma.recipe.findMany({
      where: {
        AND: [{ OR: whereConditions }, ...(whereCursor ? [whereCursor] : [])],
      },
      select: recipeSummarySelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: resolvedLimit + 1,
    }),
    prisma.recipe.count({
      where: { OR: whereConditions },
    }),
  ])

  const sliced = recipes.slice(0, resolvedLimit)
  const next = recipes.length > resolvedLimit ? recipes[resolvedLimit] : null

  return {
    recipes: localizeRecipeSummaries(sliced, locale),
    nextCursor: next
      ? encodeRecipeResultsCursor({
          createdAt: next.createdAt.toISOString(),
          id: next.id,
        })
      : null,
    currentCount: count,
    targetCount: DEFAULT_TARGET_COUNT,
    isGenerating: count < DEFAULT_TARGET_COUNT,
  }
}
