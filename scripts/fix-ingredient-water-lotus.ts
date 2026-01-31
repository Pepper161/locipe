import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

const WATER_ID = 51
const LOTUS_NAME = 'lotus root'
const LOTUS_NAME_JA = '蓮根'
const LOTUS_ALIASES = [
  'lotus root',
  'lotus roots',
  'water lily root',
  'water lily roots',
  'lotus rhizome',
  'lotus stem',
  'renkon',
  'れんこん',
  '蓮根',
  '連根',
  'nilufer root',
  'nilufer roots',
]

const LOTUS_KEYWORDS = ['lotus', 'renkon', 'れんこん', '蓮根']

function normalizeLower(value?: string | null) {
  return (value ?? '').trim().toLowerCase()
}

function isLotusText(value?: string | null) {
  const text = (value ?? '').toLowerCase()
  return LOTUS_KEYWORDS.some((keyword) => text.includes(keyword))
}

function isLotusRecipe(recipe: {
  name: string
  nameJa: string
  description: string | null
  descriptionJa: string | null
}) {
  return (
    isLotusText(recipe.name) ||
    isLotusText(recipe.nameJa) ||
    isLotusText(recipe.description) ||
    isLotusText(recipe.descriptionJa)
  )
}

async function main() {
  const water = await prisma.ingredient.findUnique({
    where: { id: WATER_ID },
  })

  if (!water) {
    console.log(`[fix] ingredient id=${WATER_ID} not found`)
    return
  }

  const recipeIngredientCount = await prisma.recipeIngredient.count({
    where: { ingredientId: WATER_ID },
  })
  const generationIngredientCount = await prisma.recipe.count({
    where: { generationIngredientId: WATER_ID },
  })
  const generationRequestCount = await prisma.generationRequestIngredient.count({
    where: { ingredientId: WATER_ID },
  })

  console.log('[fix] water refs', {
    recipeIngredientCount,
    generationIngredientCount,
    generationRequestCount,
  })

  let lotus = await prisma.ingredient.findUnique({
    where: { name: LOTUS_NAME },
  })

  if (!lotus) {
    lotus = await prisma.ingredient.create({
      data: {
        name: LOTUS_NAME,
        nameJa: LOTUS_NAME_JA,
        aliases: LOTUS_ALIASES,
        status: 'DRAFT',
      },
    })
    console.log('[fix] created lotus ingredient', { id: lotus.id })
  } else {
    console.log('[fix] lotus ingredient exists', { id: lotus.id })
  }

  const lotusAliasSet = new Set(LOTUS_ALIASES.map((alias) => alias.toLowerCase()))
  const waterAliases = water.aliases ?? []
  const nextWaterAliases = waterAliases.filter(
    (alias) => !lotusAliasSet.has(normalizeLower(alias))
  )

  if (nextWaterAliases.length !== waterAliases.length) {
    await prisma.ingredient.update({
      where: { id: WATER_ID },
      data: { aliases: nextWaterAliases },
    })
    console.log('[fix] removed lotus aliases from water', {
      removed: waterAliases.length - nextWaterAliases.length,
    })
  } else {
    console.log('[fix] no lotus aliases to remove from water')
  }

  const recipeIngredients = await prisma.recipeIngredient.findMany({
    where: { ingredientId: WATER_ID },
    include: {
      recipe: {
        select: {
          id: true,
          name: true,
          nameJa: true,
          description: true,
          descriptionJa: true,
        },
      },
    },
  })

  let movedRecipeIngredients = 0
  for (const item of recipeIngredients) {
    if (!isLotusRecipe(item.recipe)) {
      continue
    }

    const alreadyHasLotus = await prisma.recipeIngredient.findUnique({
      where: {
        recipeId_ingredientId: {
          recipeId: item.recipeId,
          ingredientId: lotus.id,
        },
      },
    })

    await prisma.$transaction(async (tx) => {
      if (!alreadyHasLotus) {
        await tx.recipeIngredient.create({
          data: {
            recipeId: item.recipeId,
            ingredientId: lotus.id,
            amount: item.amount,
            unit: item.unit,
            note: item.note,
          },
        })
      }

      await tx.recipeIngredient.delete({
        where: {
          recipeId_ingredientId: {
            recipeId: item.recipeId,
            ingredientId: WATER_ID,
          },
        },
      })
    })

    movedRecipeIngredients += 1
  }

  const generationRecipes = await prisma.recipe.findMany({
    where: { generationIngredientId: WATER_ID },
    select: {
      id: true,
      name: true,
      nameJa: true,
      description: true,
      descriptionJa: true,
    },
  })

  let movedGenerationRecipes = 0
  for (const recipe of generationRecipes) {
    if (!isLotusRecipe(recipe)) {
      continue
    }
    await prisma.recipe.update({
      where: { id: recipe.id },
      data: { generationIngredientId: lotus.id },
    })
    movedGenerationRecipes += 1
  }

  const generationLinks = await prisma.generationRequestIngredient.findMany({
    where: { ingredientId: WATER_ID },
    include: {
      request: {
        select: { id: true, params: true },
      },
    },
  })

  let movedGenerationLinks = 0
  for (const link of generationLinks) {
    const params = link.request.params as { ingredientName?: string } | null
    if (!isLotusText(params?.ingredientName ?? null)) {
      continue
    }

    const exists = await prisma.generationRequestIngredient.findUnique({
      where: {
        requestId_ingredientId: {
          requestId: link.requestId,
          ingredientId: lotus.id,
        },
      },
    })

    await prisma.$transaction(async (tx) => {
      if (!exists) {
        await tx.generationRequestIngredient.create({
          data: {
            requestId: link.requestId,
            ingredientId: lotus.id,
          },
        })
      }
      await tx.generationRequestIngredient.delete({
        where: {
          requestId_ingredientId: {
            requestId: link.requestId,
            ingredientId: WATER_ID,
          },
        },
      })
    })

    movedGenerationLinks += 1
  }

  console.log('[fix] move summary', {
    movedRecipeIngredients,
    movedGenerationRecipes,
    movedGenerationLinks,
  })

  const finalCounts = {
    recipeIngredientCount: await prisma.recipeIngredient.count({
      where: { ingredientId: WATER_ID },
    }),
    generationIngredientCount: await prisma.recipe.count({
      where: { generationIngredientId: WATER_ID },
    }),
    generationRequestCount: await prisma.generationRequestIngredient.count({
      where: { ingredientId: WATER_ID },
    }),
  }

  console.log('[fix] water refs after', finalCounts)
}

main()
  .catch((error) => {
    console.error('[fix] failed', error)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
