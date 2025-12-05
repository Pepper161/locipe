import { Prisma } from '@prisma/client'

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
            aliases: true
            imageUrl: true
          }
        }
      }
    }
  }
}>
export type SupportedLocale = 'en' | 'ja'
export type LocalizedRecipe = Omit<
  RecipeWithIngredients,
  | 'name'
  | 'description'
  | 'instructions'
  | 'nameEn'
  | 'nameJa'
  | 'descriptionEn'
  | 'descriptionJa'
  | 'instructionsEn'
  | 'instructionsJa'
> & {
  name: string
  description: string | null
  instructions: string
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
