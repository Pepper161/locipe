import { GoogleGenerativeAI } from '@google/generative-ai'
import { z } from 'zod'

import type { Prisma } from '@prisma/client'
import { prisma } from '../prisma'
import type { RecipeWithIngredients } from '../types'

type DraftParams = {
  ingredientName: string
  region?: string | null
  hints?: string | null
  locationHint?: string | null
  apiKey: string
  model: string
  skipCache?: boolean
}

type DraftRecipePayload = z.infer<typeof draftRecipeSchema>

type GenContentPart = { text?: string }
type GenCandidate = { content?: { parts?: GenContentPart[] } }
type GenResult = {
  response?: { candidates?: GenCandidate[] }
  candidates?: GenCandidate[]
}

const DESCRIPTION_SUFFIX = ' (AI Generated Draft)'
const DESCRIPTION_SUFFIX_JA = '（AI生成の下書き）'
const CACHE_WINDOW_MS = 24 * 60 * 60 * 1000
const CONTENT_STATUS_DRAFT = 'DRAFT' as const

const draftRecipeSchema = z.object({
  recipe: z.object({
    titleEn: z.string().min(1),
    titleJa: z.string().min(1),
    descriptionEn: z.string().min(1),
    descriptionJa: z.string().min(1),
    region: z.literal('Malaysia'),
    servings: z.literal(1),
    ingredients: z
      .array(
        z.object({
          nameEn: z.string().min(1),
          nameJa: z.string().min(1),
          quantityEn: z.string().min(1),
          quantityJa: z.string().min(1),
          notesEn: z.string().optional().nullable(),
          notesJa: z.string().optional().nullable(),
        })
      )
      .min(1),
    steps: z
      .array(
        z.object({
          order: z.number().int().positive(),
          textEn: z.string().min(1),
          textJa: z.string().min(1),
        })
      )
      .min(1),
    safetyNotesEn: z.array(z.string().min(1)).min(1),
    safetyNotesJa: z.array(z.string().min(1)).min(1),
    tagsEn: z.array(z.string().min(1)).min(1),
    tagsJa: z.array(z.string().min(1)).min(1),
  }),
  imagePrompt: z.string().min(1),
})

function buildPrompt(
  ingredientName: string,
  hints?: string | null,
  locationHint?: string | null
) {
  return `You are an AI chef inspired by Malaysian home cooking. Propose a localized, inspired recipe (do NOT assert it is traditional).

Return ONLY JSON with this shape (no code fences):
{
  "recipe": {
    "titleEn": "string",
    "titleJa": "string",
    "descriptionEn": "string (must mention it's inspired/local-style, not guaranteed traditional)",
    "descriptionJa": "string (Japanese version of descriptionEn)",
    "region": "Malaysia",
    "servings": 1,
    "ingredients": [
      {
        "nameEn": "string",
        "nameJa": "string",
        "quantityEn": "string",
        "quantityJa": "string",
        "notesEn": "string?",
        "notesJa": "string?"
      }
    ],
    "steps": [
      { "order": 1, "textEn": "string", "textJa": "string" }
    ],
    "safetyNotesEn": ["string"],
    "safetyNotesJa": ["string"],
    "tagsEn": ["string"],
    "tagsJa": ["string"]
  },
  "imagePrompt": "English appetizing plated food photo prompt at 45-degree angle on clean background"
}

Main ingredient: ${ingredientName}
User hints: ${hints || 'none'}
Location hint: ${locationHint || 'none'}
Rules: concise steps, include heating/allergy/hygiene in safetyNotes, servings=1, output JSON only.`
}

function extractText(result: GenResult | null | undefined): string | null {
  const candidates = result?.response?.candidates ?? result?.candidates ?? []
  const partText =
    candidates[0]?.content?.parts?.find((p) => p.text)?.text ??
    candidates[0]?.content?.parts?.[0]?.text
  return partText ?? null
}

function extractJsonBlock(text: string): string | null {
  const fenced = text.match(/```json\s*([\s\S]*?)```/i)
  if (fenced?.[1]) return fenced[1]
  const direct = text.match(/\{[\s\S]*\}/)
  return direct ? direct[0] : null
}

async function findOrCreateIngredient(name: string) {
  const trimmed = name.trim()
  if (!trimmed) throw new Error('Ingredient name required')

  const existing = await prisma.ingredient.findFirst({
    where: { name: { equals: trimmed, mode: 'insensitive' } },
  })
  if (existing) return existing

  return prisma.ingredient.create({
    data: {
      name: trimmed,
      aliases: [],
      status: CONTENT_STATUS_DRAFT,
    },
  })
}

async function findRecentDraft(ingredientName: string) {
  const since = new Date(Date.now() - CACHE_WINDOW_MS)
  return prisma.recipe.findFirst({
    where: {
      status: CONTENT_STATUS_DRAFT,
      createdAt: { gte: since },
      recipeIngredients: {
        some: {
          ingredient: {
            name: { equals: ingredientName, mode: 'insensitive' },
          },
        },
      },
    },
    include: {
      recipeIngredients: {
        include: {
          ingredient: {
            select: { id: true, name: true, aliases: true, imageUrl: true },
          },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  }) as unknown as Promise<RecipeWithIngredients | null>
}

function buildInstructions(
  steps: DraftRecipePayload['recipe']['steps'],
  field: 'textEn' | 'textJa'
) {
  return steps
    .slice()
    .sort((a, b) => a.order - b.order)
    .map((step) => `${step.order}. ${step[field]}`)
    .join('\n')
}

function buildNote(quantity: string, notes?: string | null) {
  const parts = [quantity]
  if (notes) parts.push(notes)
  return parts.filter(Boolean).join(' / ')
}

function mergeNoteVariants(noteEn: string, noteJa: string) {
  if (noteEn && noteJa && noteEn !== noteJa) {
    return `${noteEn}||${noteJa}`
  }
  return noteEn || noteJa
}

export async function generateDraftRecipe(
  params: DraftParams
): Promise<RecipeWithIngredients | null> {
  try {
    const ingredientName = params.ingredientName.trim()
    if (!ingredientName) return null

    if (!params.skipCache) {
      const cached = await findRecentDraft(ingredientName)
      if (cached) return cached
    }

    const prompt = buildPrompt(ingredientName, params.hints, params.locationHint)
    const genAI = new GoogleGenerativeAI(params.apiKey)
    const model = genAI.getGenerativeModel({
      model: params.model,
      generationConfig: { responseMimeType: 'application/json' },
    })

    const result = await model.generateContent({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
    })

    const text = extractText(result)
    const jsonText = text ? extractJsonBlock(text) : null
    if (!jsonText) {
      console.error('Draft recipe JSON missing')
      return null
    }

    const parsed = draftRecipeSchema.safeParse(JSON.parse(jsonText))
    if (!parsed.success) {
      console.error('Draft recipe validation failed', parsed.error.flatten())
      return null
    }

    const payload = parsed.data
    const descriptionEnWithSuffix = payload.recipe.descriptionEn.endsWith(
      DESCRIPTION_SUFFIX
    )
      ? payload.recipe.descriptionEn
      : `${payload.recipe.descriptionEn}${DESCRIPTION_SUFFIX}`
    const descriptionJaWithSuffix = payload.recipe.descriptionJa.endsWith(
      DESCRIPTION_SUFFIX_JA
    )
      ? payload.recipe.descriptionJa
      : `${payload.recipe.descriptionJa}${DESCRIPTION_SUFFIX_JA}`

    const primaryIngredient = await findOrCreateIngredient(ingredientName)
    const ingredients = await Promise.all(
      payload.recipe.ingredients.map((item) =>
        findOrCreateIngredient(item.nameEn)
      )
    )

    const recipeIngredientMap = new Map<number, { note: string }>()
    payload.recipe.ingredients.forEach((item, index) => {
      const ing = ingredients[index]
      const noteEn = buildNote(item.quantityEn, item.notesEn)
      const noteJa = buildNote(item.quantityJa, item.notesJa)
      const note = mergeNoteVariants(noteEn, noteJa)
      recipeIngredientMap.set(ing.id, { note })
    })

    if (!recipeIngredientMap.has(primaryIngredient.id)) {
      recipeIngredientMap.set(primaryIngredient.id, {
        note: payload.recipe.ingredients[0]
          ? mergeNoteVariants(
              buildNote(
                payload.recipe.ingredients[0].quantityEn,
                payload.recipe.ingredients[0].notesEn
              ),
              buildNote(
                payload.recipe.ingredients[0].quantityJa,
                payload.recipe.ingredients[0].notesJa
              )
            )
          : 'Main ingredient',
      })
    }

    const instructionsEn = buildInstructions(payload.recipe.steps, 'textEn')
    const instructionsJa = buildInstructions(payload.recipe.steps, 'textJa')
    const generationMetadata: Prisma.JsonObject = {
      prompt: prompt.length > 2000 ? `${prompt.slice(0, 2000)}...` : prompt,
      model: params.model,
      sourceIngredient: ingredientName,
      region: payload.recipe.region,
      safetyNotesEn: payload.recipe.safetyNotesEn,
      safetyNotesJa: payload.recipe.safetyNotesJa,
      tagsEn: payload.recipe.tagsEn,
      tagsJa: payload.recipe.tagsJa,
    }
    if (params.hints) generationMetadata.hints = params.hints
    if (params.locationHint) generationMetadata.locationHint = params.locationHint

    const created = await prisma.recipe.create({
      data: {
        name: payload.recipe.titleEn,
        nameEn: payload.recipe.titleEn,
        nameJa: payload.recipe.titleJa,
        description: descriptionEnWithSuffix,
        descriptionEn: descriptionEnWithSuffix,
        descriptionJa: descriptionJaWithSuffix,
        imageUrl: null,
        baseServings: 1,
        spiceLevel: 0,
        region: payload.recipe.region,
        instructions: instructionsEn,
        instructionsEn,
        instructionsJa,
        status: CONTENT_STATUS_DRAFT,
        generationMetadata,
        imagePrompt: payload.imagePrompt,
        recipeIngredients: {
          create: Array.from(recipeIngredientMap.entries()).map(
            ([ingredientId, info]) => ({
              ingredient: { connect: { id: ingredientId } },
              amount: null,
              unit: null,
              note: info.note,
            })
          ),
        },
      },
      include: {
        recipeIngredients: {
          include: {
            ingredient: {
              select: {
                id: true,
                name: true,
                aliases: true,
                imageUrl: true,
              },
            },
          },
        },
      },
    }) as unknown as RecipeWithIngredients

    return created
  } catch (error) {
    console.error('Draft recipe generation failed', error)
    return null
  }
}
