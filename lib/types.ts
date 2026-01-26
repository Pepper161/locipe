import type { Prisma } from '@prisma/client'

export type ContentStatus = 'OFFICIAL' | 'DRAFT'
export type ImageStatus = 'NONE' | 'PENDING' | 'READY' | 'FAILED'

// Gemini APIのレスポンス型
export interface GeminiIngredientResponse {
  ingredientName: string
  ingredientNameJa?: string
  description?: string
  descriptionEn?: string
  descriptionJa?: string
  confidence: number
  alternatives?: string[]
}

// Prismaから材料込みで取得する際の型
export type RecipeWithIngredients = Prisma.RecipeGetPayload<{
  include: {
    recipeIngredients: {
      include: {
        ingredient: {
          select: {
            id: true
            name: true
            nameJa: true
            aliases: true
            imageUrl: true
            imageStatus: true
            imageError: true
            imageGeneratedAt: true
          }
        }
      }
    }
  }
}> & {
  status?: ContentStatus
  generationMetadata?: Prisma.JsonValue | null
  imagePrompt?: string | null
  imageStatus?: ImageStatus
  imageError?: string | null
  imageGeneratedAt?: Date | string | null
}
export type SupportedLocale = 'en' | 'ja'
export type LocalizedRecipe = Omit<
  RecipeWithIngredients,
  | 'name'
  | 'description'
  | 'instructions'
  | 'nameJa'
  | 'descriptionJa'
  | 'instructionsJa'
> & {
  name: string
  description: string | null
  instructions: string
  status: ContentStatus
  generationMetadata: Prisma.JsonValue | null
  imagePrompt: string | null
  imageStatus: ImageStatus
  imageError: string | null
  imageGeneratedAt: string | Date | null
}
// 画像アップロードのリクエスト型
export interface ImageUploadRequest {
  image: File
  hints?: string // ユーザーからのヒント（色、形など）
  location?: {
    latitude: number
    longitude: number
  }
}

export interface NearbyStore {
  placeId: string | null
  name: string
  address: string | null
  rating: number | null
  userRatingsTotal: number | null
  openNow: boolean | null
  mapUrl?: string | null
  location: {
    latitude: number
    longitude: number
  } | null
}
