import Anthropic from '@anthropic-ai/sdk'
import { z } from 'zod'

// レビュー結果のスキーマ定義
const reviewResultSchema = z.object({
  approved: z.boolean(),
  qualityScore: z.number().int().min(0).max(100),
  issues: z.array(
    z.object({
      category: z.enum(['safety', 'nutrition', 'logic', 'cultural', 'other']),
      severity: z.enum(['critical', 'major', 'minor']),
      description: z.string(),
    })
  ),
  suggestions: z.array(z.string()),
  reasoning: z.string(),
})

export type ReviewResult = z.infer<typeof reviewResultSchema>

type DraftRecipePayload = {
  recipe: {
    title: string
    description: string
    region: string
    servings: number
    ingredients: Array<{
      name: string
      quantity: string
      notes?: string | null
    }>
    steps: Array<{
      order: number
      text: string
    }>
    safetyNotes: string[]
    tags: string[]
  }
}

/**
 * Claudeを使用してGemini生成レシピを検証する
 */
export async function reviewRecipeWithClaude(
  recipePayload: DraftRecipePayload,
  apiKey: string
): Promise<ReviewResult> {
  const client = new Anthropic({ apiKey })

  const prompt = buildReviewPrompt(recipePayload)

  try {
    const response = await client.messages.create({
      model: 'claude-sonnet-4-5-20250929',
      max_tokens: 2000,
      messages: [
        {
          role: 'user',
          content: prompt,
        },
      ],
    })

    // レスポンスからJSONを抽出
    const content = response.content[0]
    if (content.type !== 'text') {
      throw new Error('Unexpected response type from Claude')
    }

    const jsonText = extractJsonFromText(content.text)
    const parsed = JSON.parse(jsonText)

    // スキーマ検証
    const validated = reviewResultSchema.parse(parsed)

    return validated
  } catch (error) {
    console.error('Claude recipe review failed:', error)

    // エラー時のフォールバック: 自動却下
    return {
      approved: false,
      qualityScore: 0,
      issues: [
        {
          category: 'other',
          severity: 'critical',
          description: `Claude API error: ${error instanceof Error ? error.message : 'Unknown error'}`,
        },
      ],
      suggestions: ['Please try again or review manually'],
      reasoning: 'Failed to complete automated review due to API error',
    }
  }
}

function buildReviewPrompt(payload: DraftRecipePayload): string {
  const { recipe } = payload

  return `You are a professional recipe reviewer tasked with evaluating AI-generated recipes for quality, safety, and accuracy.

Recipe to Review:
Title: ${recipe.title}
Description: ${recipe.description}
Region: ${recipe.region}
Servings: ${recipe.servings}

Ingredients:
${recipe.ingredients.map((ing, i) => `${i + 1}. ${ing.name} - ${ing.quantity}${ing.notes ? ` (${ing.notes})` : ''}`).join('\n')}

Instructions:
${recipe.steps.map((step) => `${step.order}. ${step.text}`).join('\n')}

Safety Notes:
${recipe.safetyNotes.map((note, i) => `- ${note}`).join('\n')}

Tags: ${recipe.tags.join(', ')}

---

Please review this recipe thoroughly and provide a structured evaluation in JSON format.

Your evaluation should consider:
1. **Safety**: Are there any food safety concerns? (raw ingredients, allergens, dangerous combinations)
2. **Nutrition**: Is this a reasonably balanced meal?
3. **Cooking Logic**: Do the steps make sense? Are cooking times/temperatures realistic?
4. **Cultural Authenticity**: Does this seem like a plausible ${recipe.region} dish?
5. **Completeness**: Are all necessary steps and ingredients included?
6. **Clarity**: Are instructions clear and easy to follow?

Scoring Guide:
- 90-100: Excellent recipe, ready to publish
- 80-89: Good recipe with minor improvements needed
- 60-79: Acceptable but needs review and improvements
- 40-59: Significant issues, major revision needed
- 0-39: Unacceptable, should be rejected

CRITICAL: If there are ANY safety issues (severity: "critical"), the recipe MUST be rejected (approved: false).

Output ONLY valid JSON in this exact format:
{
  "approved": boolean,
  "qualityScore": number (0-100),
  "issues": [
    {
      "category": "safety" | "nutrition" | "logic" | "cultural" | "other",
      "severity": "critical" | "major" | "minor",
      "description": "详细描述"
    }
  ],
  "suggestions": ["改善提案1", "改善提案2"],
  "reasoning": "判定理由の説明（2-3文）"
}

Provide your review now:`
}

/**
 * テキストからJSONブロックを抽出
 */
function extractJsonFromText(text: string): string {
  // コードフェンスで囲まれている場合
  const fencedMatch = text.match(/```json\s*([\s\S]*?)```/i)
  if (fencedMatch?.[1]) {
    return fencedMatch[1].trim()
  }

  // 直接JSONオブジェクトの場合
  const directMatch = text.match(/\{[\s\S]*\}/)
  if (directMatch) {
    return directMatch[0].trim()
  }

  throw new Error('No JSON found in Claude response')
}
