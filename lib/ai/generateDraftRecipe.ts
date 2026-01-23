import { GoogleGenerativeAI, SchemaType } from '@google/generative-ai'
import type { ObjectSchema } from '@google/generative-ai'
import { z } from 'zod'

import { randomUUID } from 'crypto'
import { Prisma } from '@prisma/client'
import { prisma } from '../prisma'
import type { RecipeWithIngredients, SupportedLocale } from '../types'
import { findOrCreateGenerationRequest } from '../generation-request'
import { invalidateIngredientCache, normalizeIngredientLabel } from '../ingredients'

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

type ValidationIssue = {
  code:
    | 'json_missing'
    | 'json_parse_error'
    | 'schema_invalid'
    | 'quantity_invalid'
    | 'language_invalid'
    | 'duplicate_name_exact'
    | 'duplicate_name_similar'
    | 'duplicate_ingredients_overlap'
    | 'repair_failed'
  field?: string
  detail?: string
}

const nowMs = () => Date.now()

const DESCRIPTION_SUFFIX = ' (AI Generated Draft)'
const DESCRIPTION_SUFFIX_JA = '（AI生成の下書き）'
const CACHE_WINDOW_MS = 24 * 60 * 60 * 1000
const CONTENT_STATUS_DRAFT = 'DRAFT' as const
const MAX_REPAIR_ATTEMPTS = 1
const MAX_ALLOWED_AMOUNT = 1000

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

const RECIPE_REQUIRED_FIELDS: string[] = [
  'titleEn',
  'titleJa',
  'descriptionEn',
  'descriptionJa',
  'region',
  'servings',
  'ingredients',
  'steps',
  'safetyNotesEn',
  'safetyNotesJa',
  'tagsEn',
  'tagsJa',
]

const INGREDIENT_REQUIRED_FIELDS: string[] = [
  'nameEn',
  'nameJa',
  'quantityEn',
  'quantityJa',
]

const STEP_REQUIRED_FIELDS: string[] = ['order', 'textEn', 'textJa']

const ingredientItemSchema: ObjectSchema = {
  type: SchemaType.OBJECT,
  required: INGREDIENT_REQUIRED_FIELDS,
  properties: {
    nameEn: { type: SchemaType.STRING },
    nameJa: { type: SchemaType.STRING },
    quantityEn: { type: SchemaType.STRING },
    quantityJa: { type: SchemaType.STRING },
    notesEn: { type: SchemaType.STRING, nullable: true },
    notesJa: { type: SchemaType.STRING, nullable: true },
  },
}

const stepItemSchema: ObjectSchema = {
  type: SchemaType.OBJECT,
  required: STEP_REQUIRED_FIELDS,
  properties: {
    order: { type: SchemaType.INTEGER },
    textEn: { type: SchemaType.STRING },
    textJa: { type: SchemaType.STRING },
  },
}

const recipeSchema: ObjectSchema = {
  type: SchemaType.OBJECT,
  required: RECIPE_REQUIRED_FIELDS,
  properties: {
    titleEn: { type: SchemaType.STRING },
    titleJa: { type: SchemaType.STRING },
    descriptionEn: { type: SchemaType.STRING },
    descriptionJa: { type: SchemaType.STRING },
    region: { type: SchemaType.STRING, format: 'enum', enum: ['Malaysia'] },
    servings: { type: SchemaType.INTEGER },
    ingredients: { type: SchemaType.ARRAY, items: ingredientItemSchema },
    steps: { type: SchemaType.ARRAY, items: stepItemSchema },
    safetyNotesEn: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING } },
    safetyNotesJa: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING } },
    tagsEn: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING } },
    tagsJa: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING } },
  },
}

const draftRecipeJsonSchema: ObjectSchema = {
  type: SchemaType.OBJECT,
  required: ['recipe', 'imagePrompt'],
  properties: {
    recipe: recipeSchema,
    imagePrompt: { type: SchemaType.STRING },
  },
}

const FORBIDDEN_QUANTITY_PATTERN =
  /to taste|as needed|as required|\u9069\u91cf|\u304a\u597d\u307f|\u5c11\u3005|\u9069\u5b9c/i
const JAPANESE_CHAR_PATTERN = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9faf]/
const TITLE_NORMALIZE_PATTERN = /[^a-z0-9]+/g

const STRICT_UNITS = [
  'g',
  'kg',
  'ml',
  'l',
  'tsp',
  'tbsp',
  'cup',
  'piece',
  'clove',
  'bunch',
  'slice',
  'pinch',
  'stalk',
  'leaf',
] as const

const NORMAL_UNITS = [
  ...STRICT_UNITS,
  'cm',
  'inch',
  'oz',
  'lb',
  'dash',
  'can',
  'pack',
] as const

const UNIT_ALIASES: Array<{ pattern: RegExp; unit: string }> = [
  { pattern: /\bkg\b|\d+kg\b/i, unit: 'kg' },
  { pattern: /\bg\b|\d+g\b|\bgrams?\b|\bgr\b/i, unit: 'g' },
  { pattern: /\bml\b|\d+ml\b|\bcc\b/i, unit: 'ml' },
  { pattern: /\bl\b|\d+l\b|liter|litre/i, unit: 'l' },
  { pattern: /\btbsp\b|tablespoon|\bT\b/i, unit: 'tbsp' },
  { pattern: /\btsp\b|teaspoon|\bt\b/i, unit: 'tsp' },
  { pattern: /\bcup(s)?\b/i, unit: 'cup' },
  { pattern: /\bpiece(s)?\b|\bpc(s)?\b/i, unit: 'piece' },
  { pattern: /\bclove(s)?\b/i, unit: 'clove' },
  { pattern: /\bbunch(es)?\b/i, unit: 'bunch' },
  { pattern: /\bstalk(s)?\b/i, unit: 'stalk' },
  { pattern: /\bleaf\b|\bleaves\b/i, unit: 'leaf' },
  { pattern: /\bcm\b/i, unit: 'cm' },
  { pattern: /\binch(es)?\b/i, unit: 'inch' },
  { pattern: /\bslice(s)?\b/i, unit: 'slice' },
  { pattern: /\bpinch\b/i, unit: 'pinch' },
  { pattern: /\boz\b|ounce(s)?/i, unit: 'oz' },
  { pattern: /\blb\b|pound(s)?/i, unit: 'lb' },
  { pattern: /\bdash\b/i, unit: 'dash' },
  { pattern: /\bcan(s)?\b/i, unit: 'can' },
  { pattern: /\bpack(et)?(s)?\b/i, unit: 'pack' },
  { pattern: /\u5c0f\u3055\u3058/, unit: 'tsp' },
  { pattern: /\u5c0f\u5339/, unit: 'tsp' },
  { pattern: /\u5927\u3055\u3058/, unit: 'tbsp' },
  { pattern: /\u5927\u5339/, unit: 'tbsp' },
  { pattern: /\u30ab\u30c3\u30d7/, unit: 'cup' },
  { pattern: /\u676f/, unit: 'cup' },
  { pattern: /\u500b|\u672c|\u679a|\u3064|\u5207\u308c|\u7247/, unit: 'piece' },
  { pattern: /\u675f/, unit: 'bunch' },
  { pattern: /\u623f|\u304b\u3051/, unit: 'clove' },
  { pattern: /\u3072\u3068\u3064\u307e\u307f/, unit: 'pinch' },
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
- quantityEn MUST use numeric amounts with one of these units:
  - g, kg, ml, l, tsp, tbsp, cup, piece, clove, bunch, slice, pinch, stalk, leaf
- quantityJa MUST use numeric quantities and Japanese units such as:
  - "小さじ1", "大さじ1", "1カップ", "1個", "1本", "1枚", "1つ", "1束", "1房", "1切れ", "1片"
- Do NOT use vague words like "to taste", "as needed", "適量", "お好み", "少々".
- For salt/sugar/oil/water, choose realistic small fixed amounts instead of vague wording (e.g., "0.8 g", "5 ml", "60 ml").
`
    : `
Quantity rules (NORMAL):
- Prefer concrete quantities. Allowed units: ${NORMAL_UNITS.join(', ')}.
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

function buildCorrectionPrompt(
  originalJson: string,
  issues: ValidationIssue[],
  strictQuantities?: boolean
) {
  const issueLines = issues
    .map((issue) => {
      const field = issue.field ? ` field=${issue.field}` : ''
      const detail = issue.detail ? ` detail=${issue.detail}` : ''
      return `- ${issue.code}${field}${detail}`
    })
    .join('\n')
  const strictBlock = strictQuantities
    ? `Quantity rules (STRICT):
- Use numeric amounts and allowed units only.
- Allowed units: ${STRICT_UNITS.join(', ')}.
- Do NOT use vague words like "to taste", "as needed", "適量", "お好み", "少々".`
    : `Quantity rules (NORMAL):
- Use numeric amounts and allowed units whenever possible.
- Allowed units: ${NORMAL_UNITS.join(', ')}.`

  return `You are a JSON fixer. You will receive an invalid JSON for a recipe.
Your task: FIX ONLY the invalid fields and return corrected JSON that matches the schema.

CRITICAL:
- Output ONLY valid JSON. No markdown. No extra text.
- Do NOT change the recipe meaning or add new ingredients.
- Do NOT change titles unless they are invalid.
- Keep English fields English-only, Japanese fields Japanese-only.

Issues to fix:
${issueLines || '- (unknown issues)'}

${strictBlock}

Original JSON:
${originalJson}
`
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

function buildFailureSample(jsonText: string, limit = 1200): string {
  const safeSlice = jsonText.slice(0, limit)
  try {
    const parsed = JSON.parse(jsonText) as DraftRecipePayload
    const sample = {
      recipe: {
        titleEn: parsed.recipe?.titleEn,
        titleJa: parsed.recipe?.titleJa,
        descriptionEn: parsed.recipe?.descriptionEn,
        descriptionJa: parsed.recipe?.descriptionJa,
        region: parsed.recipe?.region,
        servings: parsed.recipe?.servings,
        ingredients: (parsed.recipe?.ingredients ?? []).slice(0, 3).map((item) => ({
          nameEn: item.nameEn,
          nameJa: item.nameJa,
          quantityEn: item.quantityEn,
          quantityJa: item.quantityJa,
          notesEn: item.notesEn,
          notesJa: item.notesJa,
        })),
        steps: (parsed.recipe?.steps ?? []).slice(0, 2).map((step) => ({
          order: step.order,
          textEn: step.textEn,
          textJa: step.textJa,
        })),
      },
      imagePrompt: parsed.imagePrompt,
    }
    const serialized = JSON.stringify(sample)
    return serialized.length > limit ? `${serialized.slice(0, limit)}...` : serialized
  } catch {
    return safeSlice.length > limit ? `${safeSlice.slice(0, limit)}...` : safeSlice
  }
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
    const aliases = existing.aliases ?? []
    const aliasMap = new Map<string, string>()
    aliases.forEach((alias) => {
      const normalized = normalizeIngredientLabel(alias)
      if (normalized && !aliasMap.has(normalized)) {
        aliasMap.set(normalized, alias)
      }
    })
    ;[trimmed, nameJa ?? ''].filter(Boolean).forEach((value) => {
      const normalized = normalizeIngredientLabel(value)
      if (normalized && !aliasMap.has(normalized)) {
        aliasMap.set(normalized, value.trim())
      }
    })
    const nextAliases = Array.from(aliasMap.values())
    if (nextAliases.length !== aliases.length) {
      updates.aliases = nextAliases
    }
    if (Object.keys(updates).length > 0) {
      const updated = await prisma.ingredient.update({
        where: { id: existing.id },
        data: updates,
      })
      if (updates.aliases) invalidateIngredientCache()
      return updated
    }
    return existing
  }

  const created = await prisma.ingredient.create({
    data: {
      name: trimmed,
      nameJa: nameJa ?? '',
      aliases: [trimmed, nameJa ?? ''].filter(Boolean),
      status: CONTENT_STATUS_DRAFT,
    },
  })
  invalidateIngredientCache()
  return created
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
                imageStatus: true,
                imageError: true,
                imageGeneratedAt: true,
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
  let amount = parseAmount(quantity)
  let unit = parseUnit(quantity)

  if (!unit && amount !== null && amount <= 10) {
    unit = 'piece'
  }

  if (amount === null && /\bpinch\b|\u3072\u3068\u3064\u307e\u307f/i.test(quantity)) {
    amount = 1
    unit = 'pinch'
  }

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
  return /\d/.test(value) || /\bpinch\b|\u3072\u3068\u3064\u307e\u307f/i.test(value)
}

function isAllowedAmount(value: number | null) {
  if (value === null) return false
  if (!Number.isFinite(value)) return false
  if (value <= 0) return false
  return value <= MAX_ALLOWED_AMOUNT
}

function isAllowedUnit(unit: string | null, strictUnitsOnly: boolean) {
  if (!unit) return false
  if (strictUnitsOnly) {
    return (STRICT_UNITS as readonly string[]).includes(unit)
  }
  return (NORMAL_UNITS as readonly string[]).includes(unit)
}

function normalizeTitle(value: string) {
  return value.toLowerCase().replace(TITLE_NORMALIZE_PATTERN, '').trim()
}

function normalizeTitleSafe(value: string, fallback: string) {
  const normalized = normalizeTitle(value)
  return normalized ? normalized : fallback
}

function normalizeNameForDiff(value: string) {
  const normalized = normalizeIngredientLabel(value)
  if (normalized) return normalized
  return value.trim().toLowerCase().replace(/\s+/g, ' ')
}

function buildIngredientNameSets(recipe: DraftRecipePayload['recipe']) {
  const en = new Map<string, number>()
  const ja = new Map<string, number>()
  recipe.ingredients.forEach((item) => {
    if (item.nameEn) {
      const key = normalizeNameForDiff(item.nameEn)
      en.set(key, (en.get(key) ?? 0) + 1)
    }
    if (item.nameJa) {
      const key = normalizeNameForDiff(item.nameJa)
      ja.set(key, (ja.get(key) ?? 0) + 1)
    }
  })
  return { en, ja }
}

function isValidTitleEn(value: string) {
  return value.trim().length > 0 && hasNoJapaneseChars(value)
}

function isValidTitleJa(value: string) {
  return value.trim().length > 0 && hasJapaneseChars(value)
}

function evaluateRepairDiffGuard(
  basePayload: DraftRecipePayload,
  nextPayload: DraftRecipePayload
) {
  const reasons: string[] = []
  const baseIngredients = basePayload.recipe.ingredients
  const nextIngredients = nextPayload.recipe.ingredients
  if (baseIngredients.length !== nextIngredients.length) {
    reasons.push(
      `ingredients_count_changed ${baseIngredients.length}=>${nextIngredients.length}`
    )
  }
  const baseSets = buildIngredientNameSets(basePayload.recipe)
  const nextSets = buildIngredientNameSets(nextPayload.recipe)
  if (baseSets.en.size !== nextSets.en.size) {
    reasons.push(
      `ingredients_name_en_changed size ${baseSets.en.size}=>${nextSets.en.size}`
    )
  }
  baseSets.en.forEach((count, name) => {
    if (nextSets.en.get(name) !== count) {
      reasons.push('ingredients_name_en_changed')
    }
  })
  if (baseSets.ja.size !== nextSets.ja.size) {
    reasons.push(
      `ingredients_name_ja_changed size ${baseSets.ja.size}=>${nextSets.ja.size}`
    )
  }
  baseSets.ja.forEach((count, name) => {
    if (nextSets.ja.get(name) !== count) {
      reasons.push('ingredients_name_ja_changed')
    }
  })
  const baseSteps = basePayload.recipe.steps.length
  const nextSteps = nextPayload.recipe.steps.length
  if (Math.abs(baseSteps - nextSteps) > 1) {
    reasons.push(`steps_count_changed ${baseSteps}=>${nextSteps}`)
  }
  const baseTitleEn = basePayload.recipe.titleEn
  const nextTitleEn = nextPayload.recipe.titleEn
  if (isValidTitleEn(baseTitleEn) && baseTitleEn !== nextTitleEn) {
    reasons.push('titleEn_changed')
  }
  const baseTitleJa = basePayload.recipe.titleJa
  const nextTitleJa = nextPayload.recipe.titleJa
  if (isValidTitleJa(baseTitleJa) && baseTitleJa !== nextTitleJa) {
    reasons.push('titleJa_changed')
  }
  return { ok: reasons.length === 0, reasons }
}

function isSimilarNormalizedName(a: string, b: string) {
  if (!a || !b) return false
  if (a === b) return true
  const minLen = Math.min(a.length, b.length)
  if (minLen < 6) return false
  return a.includes(b) || b.includes(a)
}

function normalizeIngredient(value: string) {
  return value.toLowerCase().replace(/\s+/g, ' ').trim()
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

function collectLanguageIssues(payload: DraftRecipePayload): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const recipe = payload.recipe
  if (!hasNoJapaneseChars(recipe.titleEn)) {
    issues.push({ code: 'language_invalid', field: 'recipe.titleEn' })
  }
  if (!hasNoJapaneseChars(recipe.descriptionEn)) {
    issues.push({ code: 'language_invalid', field: 'recipe.descriptionEn' })
  }
  if (!hasJapaneseChars(recipe.titleJa)) {
    issues.push({ code: 'language_invalid', field: 'recipe.titleJa' })
  }
  if (!hasJapaneseChars(recipe.descriptionJa)) {
    issues.push({ code: 'language_invalid', field: 'recipe.descriptionJa' })
  }
  recipe.steps.forEach((step, index) => {
    if (!hasNoJapaneseChars(step.textEn)) {
      issues.push({
        code: 'language_invalid',
        field: `recipe.steps[${index}].textEn`,
      })
    }
    if (!hasJapaneseChars(step.textJa)) {
      issues.push({
        code: 'language_invalid',
        field: `recipe.steps[${index}].textJa`,
      })
    }
  })
  recipe.ingredients.forEach((item, index) => {
    if (!hasNoJapaneseChars(item.nameEn)) {
      issues.push({
        code: 'language_invalid',
        field: `recipe.ingredients[${index}].nameEn`,
      })
    }
    if (!hasNoJapaneseChars(item.quantityEn)) {
      issues.push({
        code: 'language_invalid',
        field: `recipe.ingredients[${index}].quantityEn`,
      })
    }
    if (item.notesEn && !hasNoJapaneseChars(item.notesEn)) {
      issues.push({
        code: 'language_invalid',
        field: `recipe.ingredients[${index}].notesEn`,
      })
    }
    if (!hasJapaneseChars(item.nameJa)) {
      issues.push({
        code: 'language_invalid',
        field: `recipe.ingredients[${index}].nameJa`,
      })
    }
    if (item.notesJa && !hasJapaneseChars(item.notesJa)) {
      issues.push({
        code: 'language_invalid',
        field: `recipe.ingredients[${index}].notesJa`,
      })
    }
  })
  return issues
}

function collectQuantityIssues(
  payload: DraftRecipePayload,
  strictUnitsOnly: boolean
): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  payload.recipe.ingredients.forEach((item, index) => {
    const parsedEn = parseQuantity(item.quantityEn)
    const parsedJa = parseQuantity(item.quantityJa)
    const enValid =
      hasValidQuantity(item.quantityEn) &&
      isAllowedAmount(parsedEn.amount) &&
      isAllowedUnit(parsedEn.unit, strictUnitsOnly)
    const jaValid =
      hasValidQuantity(item.quantityJa) &&
      isAllowedAmount(parsedJa.amount) &&
      isAllowedUnit(parsedJa.unit, strictUnitsOnly)
    if (!enValid) {
      issues.push({
        code: 'quantity_invalid',
        field: `recipe.ingredients[${index}].quantityEn`,
        detail: `value="${item.quantityEn}" amount=${parsedEn.amount ?? 'null'} unit=${parsedEn.unit ?? 'null'}`,
      })
    }
    if (!jaValid) {
      issues.push({
        code: 'quantity_invalid',
        field: `recipe.ingredients[${index}].quantityJa`,
        detail: `value="${item.quantityJa}" amount=${parsedJa.amount ?? 'null'} unit=${parsedJa.unit ?? 'null'}`,
      })
    }
  })
  return issues
}

function validateIngredientQuantities(
  payload: DraftRecipePayload,
  strictUnitsOnly: boolean
) {
  return payload.recipe.ingredients.every((item) => {
    const parsedEn = parseQuantity(item.quantityEn)
    const parsedJa = parseQuantity(item.quantityJa)
    const enValid =
      hasValidQuantity(item.quantityEn) &&
      isAllowedAmount(parsedEn.amount) &&
      isAllowedUnit(parsedEn.unit, strictUnitsOnly)
    const jaValid =
      hasValidQuantity(item.quantityJa) &&
      isAllowedAmount(parsedJa.amount) &&
      isAllowedUnit(parsedJa.unit, strictUnitsOnly)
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
                imageStatus: true,
                imageError: true,
                imageGeneratedAt: true,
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

    const generationRequest = await findOrCreateGenerationRequest({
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
                imageStatus: true,
                imageError: true,
                imageGeneratedAt: true,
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
    let forbiddenNormalizedList = Array.from(forbiddenNormalized)
    let duplicateRetryCount = 0

    const genAI = new GoogleGenerativeAI(params.apiKey)
    const modelWithSchema = genAI.getGenerativeModel({
      model: params.model,
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: draftRecipeJsonSchema,
      },
    })
    const modelWithoutSchema = genAI.getGenerativeModel({
      model: params.model,
      generationConfig: {
        responseMimeType: 'application/json',
      },
    })
    let schemaFallbackUsed = false

    const shouldRetryWithoutSchema = (error: unknown) => {
      const message =
        error instanceof Error
          ? error.message
          : typeof error === 'string'
            ? error
            : ''
      if (!message) return false
      const lower = message.toLowerCase()
      return (
        lower.includes('response_schema') ||
        lower.includes('unknown name') ||
        lower.includes('proto field is not repeating')
      )
    }

    const generateContent = async (prompt: string) => {
      try {
        return await modelWithSchema.generateContent({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
        })
      } catch (error) {
        if (!schemaFallbackUsed && shouldRetryWithoutSchema(error)) {
          schemaFallbackUsed = true
          console.warn(
            '[draft-recipe] responseSchema rejected; retrying without schema'
          )
          return await modelWithoutSchema.generateContent({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
          })
        }
        throw error
      }
    }

    let payload: DraftRecipePayload | null = null
    let lastPrompt = ''
    const attemptSummaries: Array<{
      attempt: number
      success: boolean
      reason?: string
      modelMs: number
      parseMs?: number
      validateMs?: number
    }> = []
    attemptLoop: for (let attempt = 1; attempt <= 2; attempt += 1) {
      const attemptIssues: ValidationIssue[] = []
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
      const result = await generateContent(prompt)
      const modelMs = nowMs() - modelStart

      const text = extractText(result)
      let workingJsonText = text ? extractJsonBlock(text) : null
      if (!workingJsonText) {
        attemptIssues.push({ code: 'json_missing' })
        console.error('Draft recipe JSON missing', { attempt, modelMs })
        attemptSummaries.push({
          attempt,
          success: false,
          reason: 'json_missing',
          modelMs,
        })
        continue
      }

      let parseMs: number | undefined
      let validateMs: number | undefined
      let lastRepairMs: number | undefined
      let repairCount = 0
      let basePayloadForDiff: DraftRecipePayload | null = null

      while (true) {
        let parsedJson: unknown
        const parseStart = nowMs()
        try {
          parsedJson = JSON.parse(workingJsonText)
        } catch (error) {
          attemptIssues.push({
            code: 'json_parse_error',
            detail: error instanceof Error ? error.message : String(error),
          })
          parseMs = nowMs() - parseStart
          console.error('Draft recipe JSON parse error', {
            attempt,
            modelMs,
            parseMs,
            issues: attemptIssues,
            sample: buildFailureSample(workingJsonText),
          })
          attemptSummaries.push({
            attempt,
            success: false,
            reason: 'json_parse_error',
            modelMs,
            parseMs,
          })
          continue attemptLoop
        }
        const parsed = draftRecipeSchema.safeParse(parsedJson)
        parseMs = nowMs() - parseStart
        if (!parsed.success) {
          attemptIssues.push({
            code: 'schema_invalid',
            detail: JSON.stringify(parsed.error.flatten()),
          })
          if (repairCount < MAX_REPAIR_ATTEMPTS) {
            const repairPrompt = buildCorrectionPrompt(
              workingJsonText,
              attemptIssues,
              attempt > 1
            )
            const repairStart = nowMs()
            const repairResult = await generateContent(repairPrompt)
            lastRepairMs = nowMs() - repairStart
            const repairText = extractText(repairResult)
            const repairedJson = repairText ? extractJsonBlock(repairText) : null
            if (repairedJson) {
              workingJsonText = repairedJson
              repairCount += 1
              continue
            }
            attemptIssues.push({ code: 'repair_failed' })
          }
          console.error('Draft recipe validation failed', {
            attempt,
            modelMs,
            parseMs,
            repairMs: lastRepairMs,
            error: parsed.error.flatten(),
            issues: attemptIssues,
            sample: buildFailureSample(workingJsonText),
          })
          attemptSummaries.push({
            attempt,
            success: false,
            reason: 'schema_invalid',
            modelMs,
            parseMs,
          })
          continue attemptLoop
        }

        if (!basePayloadForDiff && repairCount === 0) {
          basePayloadForDiff = parsed.data
        }

        if (repairCount > 0 && basePayloadForDiff) {
          const diffResult = evaluateRepairDiffGuard(
            basePayloadForDiff,
            parsed.data
          )
          if (!diffResult.ok) {
            attemptIssues.push({
              code: 'repair_failed',
              detail: diffResult.reasons.join(' | '),
            })
            console.error('Draft recipe repair diff guard failed', {
              attempt,
              modelMs,
              parseMs,
              repairMs: lastRepairMs,
              reasons: diffResult.reasons,
              issues: attemptIssues,
              sample: buildFailureSample(workingJsonText),
            })
            attemptSummaries.push({
              attempt,
              success: false,
              reason: 'repair_failed',
              modelMs,
              parseMs,
            })
            continue attemptLoop
          }
        }

        const validateStart = nowMs()
        const strictUnitsOnly = attempt > 1
        if (!validateIngredientQuantities(parsed.data, strictUnitsOnly)) {
          attemptIssues.push(...collectQuantityIssues(parsed.data, strictUnitsOnly))
          validateMs = nowMs() - validateStart
          if (repairCount < MAX_REPAIR_ATTEMPTS) {
            const repairPrompt = buildCorrectionPrompt(
              workingJsonText,
              attemptIssues,
              attempt > 1
            )
            const repairStart = nowMs()
            const repairResult = await generateContent(repairPrompt)
            lastRepairMs = nowMs() - repairStart
            const repairText = extractText(repairResult)
            const repairedJson = repairText ? extractJsonBlock(repairText) : null
            if (repairedJson) {
              workingJsonText = repairedJson
              repairCount += 1
              continue
            }
            attemptIssues.push({ code: 'repair_failed' })
          }
          console.error('Draft recipe quantities invalid', {
            attempt,
            modelMs,
            parseMs,
            validateMs,
            repairMs: lastRepairMs,
            issues: attemptIssues,
            sample: buildFailureSample(workingJsonText),
          })
          attemptSummaries.push({
            attempt,
            success: false,
            reason: 'quantity_invalid',
            modelMs,
            parseMs,
            validateMs,
          })
          continue attemptLoop
        }

        if (!validateBilingualFields(parsed.data) && !params.allowLanguageFallback) {
          attemptIssues.push(...collectLanguageIssues(parsed.data))
          validateMs = nowMs() - validateStart
          if (repairCount < MAX_REPAIR_ATTEMPTS) {
            const repairPrompt = buildCorrectionPrompt(
              workingJsonText,
              attemptIssues,
              attempt > 1
            )
            const repairStart = nowMs()
            const repairResult = await generateContent(repairPrompt)
            lastRepairMs = nowMs() - repairStart
            const repairText = extractText(repairResult)
            const repairedJson = repairText ? extractJsonBlock(repairText) : null
            if (repairedJson) {
              workingJsonText = repairedJson
              repairCount += 1
              continue
            }
            attemptIssues.push({ code: 'repair_failed' })
          }
          console.error('Draft recipe language mix detected', {
            attempt,
            modelMs,
            parseMs,
            validateMs,
            repairMs: lastRepairMs,
            issues: attemptIssues,
            sample: buildFailureSample(workingJsonText),
          })
          attemptSummaries.push({
            attempt,
            success: false,
            reason: 'language_invalid',
            modelMs,
            parseMs,
            validateMs,
          })
          continue attemptLoop
        }
        validateMs = nowMs() - validateStart

        let dedupeMs = 0
        if (dedupeCandidates.length) {
          const dedupeStart = nowMs()
          const generatedTitle = normalizeTitle(parsed.data.recipe.titleEn)
          if (generatedTitle && forbiddenNormalized.has(generatedTitle)) {
            attemptIssues.push({ code: 'duplicate_name_exact' })
            dedupeMs = nowMs() - dedupeStart
            console.error('Draft recipe duplicate detected', {
              reason: 'name_exact',
              attempt,
              modelMs,
              parseMs,
              validateMs,
              dedupeMs,
              issues: attemptIssues,
              sample: buildFailureSample(workingJsonText),
            })
            if (duplicateRetryCount < 1) {
              duplicateRetryCount += 1
              forbiddenNames.push(parsed.data.recipe.titleEn)
              forbiddenNormalized = new Set(
                forbiddenNames.map((name) => normalizeTitle(name)).filter(Boolean)
              )
              forbiddenNormalizedList = Array.from(forbiddenNormalized)
            }
            attemptSummaries.push({
              attempt,
              success: false,
              reason: 'duplicate_name_exact',
              modelMs,
              parseMs,
              validateMs,
            })
            continue attemptLoop
          }

          if (
            generatedTitle &&
            forbiddenNormalizedList.some((name) =>
              isSimilarNormalizedName(name, generatedTitle)
            )
          ) {
            attemptIssues.push({ code: 'duplicate_name_similar' })
            dedupeMs = nowMs() - dedupeStart
            console.error('Draft recipe duplicate detected', {
              reason: 'name_similar',
              attempt,
              modelMs,
              parseMs,
              validateMs,
              dedupeMs,
              issues: attemptIssues,
              sample: buildFailureSample(workingJsonText),
            })
            if (duplicateRetryCount < 1) {
              duplicateRetryCount += 1
              forbiddenNames.push(parsed.data.recipe.titleEn)
              forbiddenNormalized = new Set(
                forbiddenNames.map((name) => normalizeTitle(name)).filter(Boolean)
              )
              forbiddenNormalizedList = Array.from(forbiddenNormalized)
            }
            attemptSummaries.push({
              attempt,
              success: false,
              reason: 'duplicate_name_similar',
              modelMs,
              parseMs,
              validateMs,
            })
            continue attemptLoop
          }

          if (hasDuplicateCandidate(parsed.data, dedupeCandidates)) {
            attemptIssues.push({ code: 'duplicate_ingredients_overlap' })
            dedupeMs = nowMs() - dedupeStart
            console.error('Draft recipe duplicate detected', {
              reason: 'ingredients_overlap',
              attempt,
              modelMs,
              parseMs,
              validateMs,
              dedupeMs,
              issues: attemptIssues,
              sample: buildFailureSample(workingJsonText),
            })
            if (duplicateRetryCount < 1) {
              duplicateRetryCount += 1
              forbiddenNames.push(parsed.data.recipe.titleEn)
              forbiddenNormalized = new Set(
                forbiddenNames.map((name) => normalizeTitle(name)).filter(Boolean)
              )
              forbiddenNormalizedList = Array.from(forbiddenNormalized)
            }
            attemptSummaries.push({
              attempt,
              success: false,
              reason: 'duplicate_ingredients_overlap',
              modelMs,
              parseMs,
              validateMs,
            })
            continue attemptLoop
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
          repairMs: lastRepairMs,
          dedupeMs,
          totalMs: attemptMs,
          issues: attemptIssues,
        })
        attemptSummaries.push({
          attempt,
          success: true,
          modelMs,
          parseMs,
          validateMs,
        })
        break
      }

      if (payload) break
    }

    if (!payload) {
      console.warn('[draft-recipe] all attempts failed', { attemptSummaries })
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

    const fallbackTitle = `t_tmp_${randomUUID().slice(0, 8)}`
    let normalizedTitle = normalizeTitleSafe(
      payload.recipe.titleEn,
      fallbackTitle
    )
    let created: RecipeWithIngredients
    try {
      created = (await prisma.recipe.create({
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
          normalizedTitle,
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
                  imageStatus: true,
                  imageError: true,
                  imageGeneratedAt: true,
                },
              },
            },
          },
        },
      })) as unknown as RecipeWithIngredients
      if (normalizedTitle === fallbackTitle) {
        const stableTitle = `t_${String(created.id).padStart(8, '0').slice(0, 8)}`
        created = (await prisma.recipe.update({
          where: { id: created.id },
          data: { normalizedTitle: stableTitle },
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
                    imageStatus: true,
                    imageError: true,
                    imageGeneratedAt: true,
                  },
                },
              },
            },
          },
        })) as unknown as RecipeWithIngredients
        normalizedTitle = stableTitle
      }
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const existing = await prisma.recipe.findFirst({
          where: {
            generationIngredientId: primaryIngredient.id,
            normalizedTitle,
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
                    imageStatus: true,
                    imageError: true,
                    imageGeneratedAt: true,
                  },
                },
              },
            },
          },
        })
        if (existing) {
          return existing as unknown as RecipeWithIngredients
        }
      }
      throw error
    }

    return created
  } catch (error) {
    console.error('Draft recipe generation failed', error)
    return null
  }
}



