import { Recipe, Ingredient, RecipeIngredient, RecipeStep } from '@prisma/client'

// Gemini APIのレスポンス型
export interface GeminiIngredientResponse {
  ingredientName: string
  confidence: number
  alternatives?: string[]
}

// レシピと材料を含む完全な型
export interface RecipeWithDetails extends Recipe {
  ingredients: (RecipeIngredient & {
    ingredient: Ingredient
  })[]
  steps: RecipeStep[]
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
