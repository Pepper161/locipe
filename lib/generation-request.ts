import { createHash } from 'crypto'

import { Prisma, type GenerationRequest } from '@prisma/client'
import { prisma } from './prisma'
import type { SupportedLocale } from './types'

export type GenerationRequestInput = {
  ingredientIds: number[]
  locale: SupportedLocale
  region?: string | null
  promptVersion: string
  params?: Prisma.JsonObject
}

export function normalizeIngredientIds(values: number[]) {
  return Array.from(new Set(values.filter(Number.isFinite))).sort((a, b) => a - b)
}

export function buildInputHash({
  ingredientIds,
  locale,
  region,
  promptVersion,
}: {
  ingredientIds: number[]
  locale: SupportedLocale
  region?: string | null
  promptVersion: string
}) {
  const ids = normalizeIngredientIds(ingredientIds)
  const payload = `v=${promptVersion}|loc=${locale}|reg=${region ?? ''}|ids=${ids.join(',')}`
  return createHash('sha256').update(payload).digest('hex')
}

export async function findOrCreateGenerationRequest(
  input: GenerationRequestInput
): Promise<GenerationRequest> {
  const inputHash = buildInputHash(input)
  const ids = normalizeIngredientIds(input.ingredientIds)

  return prisma.$transaction(async (tx) => {
    let request = await tx.generationRequest.findUnique({
      where: { inputHash },
    })

    if (!request) {
      try {
        request = await tx.generationRequest.create({
          data: {
            inputHash,
            locale: input.locale,
            region: input.region ?? null,
            params: input.params ?? undefined,
          },
        })
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002'
        ) {
          request = await tx.generationRequest.findUnique({
            where: { inputHash },
          })
        } else {
          throw error
        }
      }
    }

    if (!request) {
      throw new Error('Failed to create or resolve GenerationRequest')
    }

    if (ids.length > 0) {
      await tx.generationRequestIngredient.createMany({
        data: ids.map((ingredientId) => ({
          requestId: request!.id,
          ingredientId,
        })),
        skipDuplicates: true,
      })
    }

    return request
  })
}

export async function countRecipesByGenerationRequest(requestId: number) {
  return prisma.recipe.count({ where: { generationRequestId: requestId } })
}
