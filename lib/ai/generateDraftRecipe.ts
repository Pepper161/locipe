import { GoogleGenerativeAI } from '@google/generative-ai'
import { z } from 'zod'
import { createHash } from 'crypto'

import { Prisma } from '@prisma/client'
import { prisma } from '../prisma'
import type { RecipeWithIngredients, SupportedLocale } from '../types'

type DraftParams = {
  ingredientName: string
  region?: string | null
  hints?: string | null
  locationHint?: string | null
  locale: SupportedLocale
  promptVersion: string
  ingredientIds?: number[]
  apiKey: string
  model: string
  skipCache?: boolean
  dedupeRecipes?: RecipeWithIngredients[]
  allowLanguageFallback?: boolean
}

type DraftRecipePayload = z.infer<typeof draftRecipeSchema>

type GenContentPart = { text?: string }
type GenCandidate = { content?: { parts?: GenContentPart[] } }
type GenResult = {
  response?: { candidates?: GenCandidate[] }
  candidates?: GenCandidate[]
}

const nowMs = () => Date.now()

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

const FORBIDDEN_QUANTITY_PATTERN =
  /to taste|as needed|as required|\u9069\u91cf|\u304a\u597d\u307f|\u5c11\u3005|\u9069\u5b9c/i
const JAPANESE_CHAR_PATTERN = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9faf]/
const TITLE_NORMALIZE_PATTERN = /[^a-z0-9]+/g

const UNIT_ALIASES: Array<{ pattern: RegExp; unit: string }> = [
  { pattern: /\bkg\b/i, unit: 'kg' },
  { pattern: /\bg\b|\bgrams?\b/i, unit: 'g' },
  { pattern: /\bml\b/i, unit: 'ml' },
  { pattern: /\bl\b|liter|litre/i, unit: 'l' },
  { pattern: /\btbsp\b|tablespoon/i, unit: 'tbsp' },
  { pattern: /\btsp\b|teaspoon/i, unit: 'tsp' },
  { pattern: /\bcup(s)?\b/i, unit: 'cup' },
  { pattern: /\bpiece(s)?\b|\bpc(s)?\b/i, unit: 'piece' },
  { pattern: /\bclove(s)?\b/i, unit: 'clove' },
  { pattern: /\bstalk(s)?\b/i, unit: 'stalk' },
  { pattern: /\bleaf\b/i, unit: 'leaf' },
  { pattern: /\bcm\b/i, unit: 'cm' },
  { pattern: /\binch(es)?\b/i, unit: 'inch' },
  { pattern: /\bslice(s)?\b/i, unit: 'slice' },
  { pattern: /\bpinch\b/i, unit: 'pinch' },
  { pattern: /\u5c0f\u3055\u3058/, unit: 'tsp' },
  { pattern: /\u5927\u3055\u3058/, unit: 'tbsp' },
  { pattern: /\u30ab\u30c3\u30d7/, unit: 'cup' },
  { pattern: /\u500b|\u672c|\u679a|\u3064|\u5207\u308c/, unit: 'piece' },
  { pattern: /\u675f/, unit: 'bunch' },
  { pattern: /\u623f/, unit: 'clove' },
  { pattern: /\u676f/, unit: 'bowl' },
]
function buildPrompt(
  ingredientName: string,
  hints?: string | null,
  locationHint?: string | null,
  strictQuantities?: boolean,
  forbiddenNames?: string[]
) {
  const strictBlock = strictQuantities
    ? `
Quantity rules (STRICT):
- Every ingredient MUST include a concrete numeric quantity for 1 serving.
- quantityEn MUST use one of these formats:
  - "<number> g", "<number> ml", "<number> tsp", "<number> tbsp", "<number> cup", "<number> piece"
- quantityJa MUST use numeric quantities and Japanese units such as:
  - "小さじ1", "大さじ1", "1カップ", "1個", "1本", "1枚", "1つ", "1束", "1房", "1杯"
- Do NOT use vague words like "to taste", "as needed", "適量", "お好み", "少々".
- For salt/sugar/oil/water, choose realistic small fixed amounts instead of vague wording (e.g., "0.8 g", "5 ml", "60 ml").
`
    : `
Quantity rules (NORMAL):
- Prefer concrete quantities, but a small number of "to taste" / "適量" is allowed only if absolutely necessary.
`;

return `You are an AI chef inspired by Malaysian home cooking. Propose a localized, modern, inspired recipe (do NOT claim it is traditional or authentic).

CRITICAL OUTPUT RULES:
- Output ONLY valid JSON. No markdown. No code fences. No comments. No trailing commas.
- The JSON must exactly match the schema described below.
- All strings must be valid JSON strings.

LANGUAGE RULES (very important):
- English fields MUST be English only.
- Japanese fields MUST be Japanese only.
- Do NOT put English in Japanese fields using parentheses (e.g., "○○ (xx)") and do NOT add romanization in Japanese fields.
- Proper nouns that must remain as-is are allowed, but keep them minimal.

DESCRIPTION REQUIREMENT (must follow):
- descriptionEn MUST explicitly say it is inspired/local-style and not guaranteed traditional.
- descriptionJa MUST be the Japanese translation of descriptionEn with the same meaning.

SERVING RULE:
- servings MUST be exactly 1.

Return ONLY JSON with this exact shape:
{
  "recipe": {
    "titleEn": "string",
    "titleJa": "string",
    "descriptionEn": "string",
    "descriptionJa": "string",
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
  "imagePrompt": "string"
}

IMAGE PROMPT RULES:
- imagePrompt MUST be English only.
- Make it a single sentence.
- Must describe an appetizing plated food photo at a 45-degree angle, clean background, soft natural light.
- Must include: "no text, no watermark, no hands, no people".
- Keep it specific to the dish but avoid brand names.

RECIPE GUIDELINES:
- Use the main ingredient prominently.
- Keep steps concise and practical for home cooking.
- Include basic hygiene, heating, and allergy considerations in safetyNotes.
- Avoid extreme claims (no medical claims).

${strictBlock}

AVOID DUPLICATES (important):
- Do NOT use these existing recipe names or near-identical variants:
${(forbiddenNames && forbiddenNames.length > 0)
  ? forbiddenNames.map((name) => `- ${name}`).join('\n')
  : '- (none)'}

Inputs:
- Main ingredient: ${ingredientName}
- User hints: ${hints || 'none'}
- Location hint: ${locationHint || 'none'}
`;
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

async function findOrCreateIngredient(name: string, nameJa?: string | null) {
  const trimmed = name.trim()
  if (!trimmed) throw new Error('Ingredient name required')

  const existing = await prisma.ingredient.findFirst({
    where: { name: { equals: trimmed, mode: 'insensitive' } },
  })
  if (existing) {
    const updates: Prisma.IngredientUpdateInput = {}
    if (nameJa && !existing.nameJa) {
      updates.nameJa = nameJa
    }
    if (Object.keys(updates).length > 0) {
      return prisma.ingredient.update({
        where: { id: existing.id },
        data: updates,
      })
    }
    return existing
  }

  return prisma.ingredient.create({
    data: {
      name: trimmed,
      nameJa: nameJa ?? '',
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
            select: {
              id: true,
              name: true,
              nameJa: true,
              aliases: true,
              imageUrl: true,
            },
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

function sanitizeNote(value?: string | null) {
  if (!value) return null
  if (FORBIDDEN_QUANTITY_PATTERN.test(value)) return null
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

function mergeNoteVariants(noteEn?: string | null, noteJa?: string | null) {
  if (noteEn && noteJa && noteEn !== noteJa) {
    return `${noteEn}||${noteJa}`
  }
  return noteEn || noteJa || null
}

function extractQuantityAndNote(value: string) {
  let quantity = value.trim()
  let note: string | null = null

  const parenMatch = quantity.match(/\(([^)]+)\)/)
  if (parenMatch?.[1]) {
    note = parenMatch[1].trim()
    quantity = quantity.replace(parenMatch[0], '').trim()
  }

  const slashSplit = quantity.split(/\s+\/\s+/)
  if (slashSplit.length > 1) {
    quantity = slashSplit[0].trim()
    const tail = slashSplit.slice(1).join(' / ').trim()
    note = [note, tail].filter(Boolean).join(' / ')
  }

  return { quantity, note: note || null }
}

function parseAmount(value: string): number | null {
  const normalized = value.replace(/,/g, '').trim()
  const mixed = normalized.match(/(\d+)\s+(\d+)\s*\/\s*(\d+)/)
  if (mixed) {
    const whole = Number(mixed[1])
    const num = Number(mixed[2])
    const den = Number(mixed[3])
    if (Number.isFinite(whole) && Number.isFinite(num) && Number.isFinite(den) && den !== 0) {
      return whole + num / den
    }
  }

  const range = normalized.match(
    /(\d+(?:\.\d+)?)\s*(?:-|\u301c|~|to)\s*(\d+(?:\.\d+)?)/i
  )
  if (range) {
    const start = Number(range[1])
    const end = Number(range[2])
    if (Number.isFinite(start) && Number.isFinite(end)) {
      return (start + end) / 2
    }
  }

  const fraction = normalized.match(/(\d+)\s*\/\s*(\d+)/)
  if (fraction) {
    const num = Number(fraction[1])
    const den = Number(fraction[2])
    if (Number.isFinite(num) && Number.isFinite(den) && den !== 0) {
      return num / den
    }
  }

  const numberMatch = normalized.match(/(\d+(?:\.\d+)?)/)
  if (numberMatch) {
    const valueNum = Number(numberMatch[1])
    return Number.isFinite(valueNum) ? valueNum : null
  }

  return null
}

function parseUnit(value: string): string | null {
  for (const entry of UNIT_ALIASES) {
    if (entry.pattern.test(value)) {
      return entry.unit
    }
  }
  return null
}

function parseQuantity(value: string) {
  const { quantity, note } = extractQuantityAndNote(value)
  const amount = parseAmount(quantity)
  const unit = parseUnit(quantity)
  return { amount, unit, note }
}

function hasJapaneseChars(value: string) {
  return JAPANESE_CHAR_PATTERN.test(value)
}

function hasNoJapaneseChars(value: string) {
  return !JAPANESE_CHAR_PATTERN.test(value)
}

function hasValidQuantity(value: string) {
  if (!value) return false
  if (FORBIDDEN_QUANTITY_PATTERN.test(value)) return false
  return /\d/.test(value)
}

function normalizeTitle(value: string) {
  return value.toLowerCase().replace(TITLE_NORMALIZE_PATTERN, '').trim()
}

function normalizeIngredient(value: string) {
  return value.toLowerCase().replace(/\s+/g, ' ').trim()
}

function uniqueSortedNumbers(values: number[]) {
  return Array.from(new Set(values.filter(Number.isFinite))).sort((a, b) => a - b)
}

function buildInputHash({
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
  const ids = uniqueSortedNumbers(ingredientIds)
  const payload = `v=${promptVersion}|loc=${locale}|reg=${region ?? ''}|ids=${ids.join(',')}`
  return createHash('sha256').update(payload).digest('hex')
}

async function ensureGenerationRequest({
  ingredientIds,
  locale,
  region,
  promptVersion,
  params,
}: {
  ingredientIds: number[]
  locale: SupportedLocale
  region?: string | null
  promptVersion: string
  params?: Prisma.JsonObject
}) {
  const inputHash = buildInputHash({
    ingredientIds,
    locale,
    region,
    promptVersion,
  })

  const ids = uniqueSortedNumbers(ingredientIds)

  return prisma.$transaction(async (tx) => {
    let request = await tx.generationRequest.findUnique({
      where: { inputHash },
    })

    if (!request) {
      try {
        request = await tx.generationRequest.create({
          data: {
            inputHash,
            locale,
            region: region ?? null,
            params: params ?? null,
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

function uniqueStrings(values: string[]) {
  return Array.from(new Set(values.filter(Boolean)))
}

function getMainIngredients(ingredients: string[], limit = 3) {
  return uniqueStrings(ingredients.map(normalizeIngredient)).slice(0, limit)
}

function hasDuplicateCandidate(
  payload: DraftRecipePayload,
  existingRecipes: RecipeWithIngredients[]
) {
  if (existingRecipes.length === 0) return false

  const generatedTitle = normalizeTitle(payload.recipe.titleEn)
  if (!generatedTitle) return false

  const generatedIngredients = getMainIngredients(
    payload.recipe.ingredients.map((item) => item.nameEn)
  )
  if (generatedIngredients.length === 0) return false

  for (const recipe of existingRecipes) {
    const recipeTitle = normalizeTitle(recipe.name)
    if (!recipeTitle || recipeTitle !== generatedTitle) continue

    const existingIngredients = uniqueStrings(
      recipe.recipeIngredients.map((item) =>
        normalizeIngredient(item.ingredient.name)
      )
    )
    const overlapCount = generatedIngredients.filter((name) =>
      existingIngredients.includes(name)
    ).length
    const overlapRatio = overlapCount / generatedIngredients.length
    if (overlapRatio >= 0.5) {
      return true
    }
  }

  return false
}

function validateBilingualFields(payload: DraftRecipePayload) {
  const recipe = payload.recipe
  if (!hasNoJapaneseChars(recipe.titleEn)) return false
  if (!hasNoJapaneseChars(recipe.descriptionEn)) return false
  if (!hasJapaneseChars(recipe.titleJa)) return false
  if (!hasJapaneseChars(recipe.descriptionJa)) return false

  for (const step of recipe.steps) {
    if (!hasNoJapaneseChars(step.textEn)) return false
    if (!hasJapaneseChars(step.textJa)) return false
  }

  for (const item of recipe.ingredients) {
    if (!hasNoJapaneseChars(item.nameEn)) return false
    if (!hasNoJapaneseChars(item.quantityEn)) return false
    if (item.notesEn && !hasNoJapaneseChars(item.notesEn)) return false
    if (!hasJapaneseChars(item.nameJa)) return false
    if (item.notesJa && !hasJapaneseChars(item.notesJa)) return false
  }

  return true
}

function validateIngredientQuantities(payload: DraftRecipePayload) {
  return payload.recipe.ingredients.every((item) => {
    const parsedEn = parseQuantity(item.quantityEn)
    const parsedJa = parseQuantity(item.quantityJa)
    const enValid =
      hasValidQuantity(item.quantityEn) &&
      parsedEn.amount !== null &&
      !!parsedEn.unit
    const jaValid =
      hasValidQuantity(item.quantityJa) &&
      parsedJa.amount !== null &&
      !!parsedJa.unit
    return enValid && jaValid
  })
}

async function fetchExistingRecipesForDedupe({
  generationRequestId,
  generationIngredientId,
}: {
  generationRequestId?: number | null
  generationIngredientId?: number | null
}): Promise<RecipeWithIngredients[]> {
  if (!generationRequestId && !generationIngredientId) return []

  return prisma.recipe.findMany({
    where: {
      OR: [
        generationRequestId ? { generationRequestId } : undefined,
        generationIngredientId ? { generationIngredientId } : undefined,
      ].filter(Boolean) as Prisma.RecipeWhereInput[],
    },
    include: {
      recipeIngredients: {
        include: {
          ingredient: {
            select: {
              id: true,
              name: true,
              nameJa: true,
              aliases: true,
              imageUrl: true,
            },
          },
        },
      },
    },
  }) as unknown as Promise<RecipeWithIngredients[]>
}

export async function generateDraftRecipe(
  params: DraftParams
): Promise<RecipeWithIngredients | null> {
  try {
    const ingredientName = params.ingredientName.trim()
    if (!ingredientName) return null

    const primaryIngredient = await findOrCreateIngredient(ingredientName)
    const ingredientIds =
      params.ingredientIds && params.ingredientIds.length > 0
        ? params.ingredientIds
        : [primaryIngredient.id]

    const generationRequest = await ensureGenerationRequest({
      ingredientIds,
      locale: params.locale,
      region: params.region ?? null,
      promptVersion: params.promptVersion,
      params: {
        ingredientName,
        hints: params.hints ?? null,
        locationHint: params.locationHint ?? null,
        promptVersion: params.promptVersion,
      },
    })

    if (!params.skipCache) {
      const cached = await findRecentDraft(ingredientName)
      if (cached) {
        if (!cached.generationRequestId) {
          return (await prisma.recipe.update({
            where: { id: cached.id },
            data: { generationRequestId: generationRequest.id },
            include: {
              recipeIngredients: {
                include: {
                  ingredient: {
                    select: {
                      id: true,
                      name: true,
                      nameJa: true,
                      aliases: true,
                      imageUrl: true,
                    },
                  },
                },
              },
            },
          })) as unknown as RecipeWithIngredients
        }
        return cached
      }
    }

    const existingFromRequest = await fetchExistingRecipesForDedupe({
      generationRequestId: generationRequest.id,
      generationIngredientId: primaryIngredient.id,
    })
    const dedupeCandidates = params.dedupeRecipes?.length
      ? [...existingFromRequest, ...params.dedupeRecipes]
      : existingFromRequest
    const forbiddenNames = uniqueStrings(
      dedupeCandidates.map((recipe) => recipe.name).filter(Boolean)
    )
    let forbiddenNormalized = new Set(
      forbiddenNames.map((name) => normalizeTitle(name)).filter(Boolean)
    )
    let duplicateRetryCount = 0

    const genAI = new GoogleGenerativeAI(params.apiKey)
    const model = genAI.getGenerativeModel({
      model: params.model,
      generationConfig: { responseMimeType: 'application/json' },
    })

    let payload: DraftRecipePayload | null = null
    let lastPrompt = ''
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      const attemptStart = nowMs()
      const prompt = buildPrompt(
        ingredientName,
        params.hints,
        params.locationHint,
        attempt > 1,
        forbiddenNames
      )
      lastPrompt = prompt
      const modelStart = nowMs()
      const result = await model.generateContent({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
      })
      const modelMs = nowMs() - modelStart

      const text = extractText(result)
      const jsonText = text ? extractJsonBlock(text) : null
      if (!jsonText) {
        console.error('Draft recipe JSON missing', { attempt, modelMs })
        continue
      }

      const parseStart = nowMs()
      const parsed = draftRecipeSchema.safeParse(JSON.parse(jsonText))
      const parseMs = nowMs() - parseStart
      if (!parsed.success) {
        console.error('Draft recipe validation failed', {
          attempt,
          modelMs,
          parseMs,
          error: parsed.error.flatten(),
        })
        continue
      }

      const validateStart = nowMs()
      if (!validateIngredientQuantities(parsed.data)) {
        console.error('Draft recipe quantities invalid', { attempt, modelMs })
        continue
      }

      if (!validateBilingualFields(parsed.data) && !params.allowLanguageFallback) {
        console.error('Draft recipe language mix detected', {
          attempt,
          modelMs,
        })
        continue
      }
      const validateMs = nowMs() - validateStart

      let dedupeMs = 0
      if (dedupeCandidates.length) {
        const dedupeStart = nowMs()
        const generatedTitle = normalizeTitle(parsed.data.recipe.titleEn)
        if (generatedTitle && forbiddenNormalized.has(generatedTitle)) {
          dedupeMs = nowMs() - dedupeStart
          console.error('Draft recipe duplicate detected', {
            attempt,
            modelMs,
            parseMs,
            validateMs,
            dedupeMs,
          })
          if (duplicateRetryCount < 1) {
            duplicateRetryCount += 1
            forbiddenNames.push(parsed.data.recipe.titleEn)
            forbiddenNormalized = new Set(
              forbiddenNames.map((name) => normalizeTitle(name)).filter(Boolean)
            )
          }
          continue
        }

        if (hasDuplicateCandidate(parsed.data, dedupeCandidates)) {
          dedupeMs = nowMs() - dedupeStart
          console.error('Draft recipe duplicate detected', {
            attempt,
            modelMs,
            parseMs,
            validateMs,
            dedupeMs,
          })
          if (duplicateRetryCount < 1) {
            duplicateRetryCount += 1
            forbiddenNames.push(parsed.data.recipe.titleEn)
            forbiddenNormalized = new Set(
              forbiddenNames.map((name) => normalizeTitle(name)).filter(Boolean)
            )
          }
          continue
        }
        dedupeMs = nowMs() - dedupeStart
      }

      payload = parsed.data
      const attemptMs = nowMs() - attemptStart
      console.info('[draft-recipe] attempt stats', {
        attempt,
        modelMs,
        parseMs,
        validateMs,
        dedupeMs,
        totalMs: attemptMs,
      })
      break
    }

    if (!payload) {
      return null
    }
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

    const ingredients = await Promise.all(
      payload.recipe.ingredients.map((item) =>
        findOrCreateIngredient(item.nameEn, item.nameJa)
      )
    )

    const recipeIngredientMap = new Map<
      number,
      { amount: number | null; unit: string | null; note: string | null }
    >()
    payload.recipe.ingredients.forEach((item, index) => {
      const ing = ingredients[index]
      const parsedEn = parseQuantity(item.quantityEn)
      const parsedJa = parseQuantity(item.quantityJa)
      const amount = parsedEn.amount ?? parsedJa.amount
      const unit = parsedEn.unit ?? parsedJa.unit
      const noteEn = sanitizeNote(
        [parsedEn.note, item.notesEn].filter(Boolean).join(' / ')
      )
      const noteJa = sanitizeNote(
        [parsedJa.note, item.notesJa].filter(Boolean).join(' / ')
      )
      const note = mergeNoteVariants(noteEn, noteJa) ?? null
      recipeIngredientMap.set(ing.id, { amount, unit, note })
    })

    if (!recipeIngredientMap.has(primaryIngredient.id)) {
      const primary = payload.recipe.ingredients[0]
      const parsedPrimaryEn = primary ? parseQuantity(primary.quantityEn) : null
      const parsedPrimaryJa = primary ? parseQuantity(primary.quantityJa) : null
      const amount = parsedPrimaryEn?.amount ?? parsedPrimaryJa?.amount ?? null
      const unit = parsedPrimaryEn?.unit ?? parsedPrimaryJa?.unit ?? null
      const noteEn = sanitizeNote(
        [parsedPrimaryEn?.note, primary?.notesEn].filter(Boolean).join(' / ')
      )
      const noteJa = sanitizeNote(
        [parsedPrimaryJa?.note, primary?.notesJa].filter(Boolean).join(' / ')
      )
      const note = mergeNoteVariants(noteEn, noteJa)
      recipeIngredientMap.set(primaryIngredient.id, {
        amount,
        unit,
        note: note ?? 'Main ingredient',
      })
    }

    const instructionsEn = buildInstructions(payload.recipe.steps, 'textEn')
    const instructionsJa = buildInstructions(payload.recipe.steps, 'textJa')
    const generationMetadata: Prisma.JsonObject = {
      prompt:
        lastPrompt.length > 2000
          ? `${lastPrompt.slice(0, 2000)}...`
          : lastPrompt,
      model: params.model,
      sourceIngredient: ingredientName,
      region: payload.recipe.region,
      safetyNotesEn: payload.recipe.safetyNotesEn,
      safetyNotesJa: payload.recipe.safetyNotesJa,
      tagsEn: payload.recipe.tagsEn,
      tagsJa: payload.recipe.tagsJa,
      promptVersion: params.promptVersion,
    }
    if (params.hints) generationMetadata.hints = params.hints
    if (params.locationHint) generationMetadata.locationHint = params.locationHint

    const created = await prisma.recipe.create({
      data: {
        name: payload.recipe.titleEn,
        nameJa: payload.recipe.titleJa,
        description: descriptionEnWithSuffix,
        descriptionJa: descriptionJaWithSuffix,
        imageUrl: null,
        baseServings: 1,
        spiceLevel: 0,
        region: payload.recipe.region,
        instructions: instructionsEn,
        instructionsJa,
        status: CONTENT_STATUS_DRAFT,
        generationMetadata,
        imagePrompt: payload.imagePrompt,
        generationIngredientId: primaryIngredient.id,
        generationRequestId: generationRequest.id,
        recipeIngredients: {
          create: Array.from(recipeIngredientMap.entries()).map(
            ([ingredientId, info]) => ({
              ingredient: { connect: { id: ingredientId } },
              amount: info.amount,
              unit: info.unit,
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
                nameJa: true,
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



