import { GoogleGenerativeAI } from '@google/generative-ai'
import { z } from 'zod'

import type { Prisma } from '@prisma/client'
import { prisma } from '../prisma'
import type { RecipeWithIngredients } from '../types'
import { reviewRecipeWithClaude } from './reviewRecipe'

type DraftParams = {
  ingredientName: string
  region?: string | null
  hints?: string | null
  locationHint?: string | null
  apiKey: string
  model: string
  claudeApiKey?: string  // Claude API key for review
}

type DraftRecipePayload = z.infer<typeof draftRecipeSchema>

type GenContentPart = { text?: string }
type GenCandidate = { content?: { parts?: GenContentPart[] } }
type GenResult = {
  response?: { candidates?: GenCandidate[] }
  candidates?: GenCandidate[]
}

const DESCRIPTION_SUFFIX = ' (AI Generated Draft)'
const CACHE_WINDOW_MS = 24 * 60 * 60 * 1000
const CONTENT_STATUS_DRAFT = 'DRAFT' as const

const draftRecipeSchema = z.object({
  recipe: z.object({
    title: z.string().min(1),
    description: z.string().min(1),
    region: z.literal('Malaysia'),
    servings: z.number().int().positive(),
    ingredients: z
      .array(
        z.object({
          name: z.string().min(1),
          quantity: z.string().min(1),
          notes: z.string().optional().nullable(),
        })
      )
      .min(1),
    steps: z
      .array(
        z.object({
          order: z.number().int().positive(),
          text: z.string().min(1),
        })
      )
      .min(1),
    safetyNotes: z.array(z.string().min(1)).min(1),
    tags: z.array(z.string().min(1)).min(1),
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
    "title": "string",
    "description": "string (must mention it's inspired/local-style, not guaranteed traditional)",
    "region": "Malaysia",
    "servings": 2,
    "ingredients": [
      { "name": "string", "quantity": "string", "notes": "string?" }
    ],
    "steps": [
      { "order": 1, "text": "string" }
    ],
    "safetyNotes": ["string"],
    "tags": ["string"]
  },
  "imagePrompt": "English appetizing plated food photo prompt at 45-degree angle on clean background"
}

Main ingredient: ${ingredientName}
User hints: ${hints || 'none'}
Location hint: ${locationHint || 'none'}
Rules: concise steps, include heating/allergy/hygiene in safetyNotes, servings=2, output JSON only.`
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

function buildInstructions(steps: DraftRecipePayload['recipe']['steps']) {
  return steps
    .slice()
    .sort((a, b) => a.order - b.order)
    .map((step) => `${step.order}. ${step.text}`)
    .join('\n')
}

function buildNote(quantity: string, notes?: string | null) {
  const parts = [quantity]
  if (notes) parts.push(notes)
  return parts.filter(Boolean).join(' / ')
}

export async function generateDraftRecipe(
  params: DraftParams
): Promise<RecipeWithIngredients | null> {
  try {
    const ingredientName = params.ingredientName.trim()
    if (!ingredientName) return null

    const cached = await findRecentDraft(ingredientName)
    if (cached) return cached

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

    // Claude検証（APIキーが提供されている場合）
    let reviewResult = null
    let recipeStatus = CONTENT_STATUS_DRAFT
    let qualityScore = null

    if (params.claudeApiKey) {
      try {
        reviewResult = await reviewRecipeWithClaude(payload, params.claudeApiKey)
        qualityScore = reviewResult.qualityScore

        // スコアに基づいてステータスを決定
        if (!reviewResult.approved || reviewResult.qualityScore < 60) {
          recipeStatus = 'REJECTED'
        } else if (reviewResult.qualityScore >= 80) {
          recipeStatus = 'APPROVED'
        } else {
          recipeStatus = 'NEEDS_REVIEW'
        }

        console.log(`[Claude Review] ${payload.recipe.title}: ${recipeStatus} (${qualityScore}/100)`)
      } catch (error) {
        console.error('[Claude Review] Failed, proceeding with DRAFT status:', error)
      }
    }

    const descriptionWithSuffix = payload.recipe.description.endsWith(
      DESCRIPTION_SUFFIX
    )
      ? payload.recipe.description
      : `${payload.recipe.description}${DESCRIPTION_SUFFIX}`

    const primaryIngredient = await findOrCreateIngredient(ingredientName)
    const ingredients = await Promise.all(
      payload.recipe.ingredients.map((item) => findOrCreateIngredient(item.name))
    )

    const recipeIngredientMap = new Map<number, { note: string }>()
    payload.recipe.ingredients.forEach((item, index) => {
      const ing = ingredients[index]
      const note = buildNote(item.quantity, item.notes)
      recipeIngredientMap.set(ing.id, { note })
    })

    if (!recipeIngredientMap.has(primaryIngredient.id)) {
      recipeIngredientMap.set(primaryIngredient.id, {
        note: payload.recipe.ingredients[0]
          ? buildNote(
            payload.recipe.ingredients[0].quantity,
            payload.recipe.ingredients[0].notes
          )
          : 'Main ingredient',
      })
    }

    const instructions = buildInstructions(payload.recipe.steps)
    const generationMetadata: Prisma.JsonObject = {
      prompt: prompt.length > 2000 ? `${prompt.slice(0, 2000)}...` : prompt,
      model: params.model,
      sourceIngredient: ingredientName,
      region: payload.recipe.region,
      safetyNotes: payload.recipe.safetyNotes,
      tags: payload.recipe.tags,
    }
    if (params.hints) generationMetadata.hints = params.hints
    if (params.locationHint) generationMetadata.locationHint = params.locationHint

    const created = await prisma.recipe.create({
      data: {
        name: payload.recipe.title,
        nameEn: payload.recipe.title,
        nameJa: payload.recipe.title,
        description: descriptionWithSuffix,
        descriptionEn: descriptionWithSuffix,
        descriptionJa: descriptionWithSuffix,
        imageUrl: null,
        baseServings: payload.recipe.servings,
        spiceLevel: 0,
        region: payload.recipe.region,
        instructions,
        instructionsEn: instructions,
        instructionsJa: instructions,
        status: recipeStatus,
        qualityScore,
        reviewMetadata: reviewResult ? (reviewResult as unknown as Prisma.JsonObject) : null,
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
