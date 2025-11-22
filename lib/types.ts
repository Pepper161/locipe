import { Prisma } from '@prisma/client'

// Gemini APIのレスポンス型
export interface GeminiIngredientResponse {
  ingredientName: string
  ingredientNameJa?: string
  description?: string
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

// 画像アップロードのリクエスト型
export interface ImageUploadRequest {
  image: File
  hints?: string // ユーザーからのヒント（色、形など）
  location?: {
    latitude: number
    longitude: number
  }
}
