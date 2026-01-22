/*
  Warnings:

  - You are about to drop the column `nameEn` on the `Ingredient` table. All the data in the column will be lost.
  - You are about to drop the column `descriptionEn` on the `Recipe` table. All the data in the column will be lost.
  - You are about to drop the column `instructionsEn` on the `Recipe` table. All the data in the column will be lost.
  - You are about to drop the column `nameEn` on the `Recipe` table. All the data in the column will be lost.

*/
-- DropForeignKey
ALTER TABLE "RecipeIngredient" DROP CONSTRAINT "RecipeIngredient_recipeId_fkey";

-- DropForeignKey
ALTER TABLE "Review" DROP CONSTRAINT "Review_recipeId_fkey";

-- AlterTable
ALTER TABLE "Ingredient" DROP COLUMN "nameEn";

-- AlterTable
ALTER TABLE "Recipe" DROP COLUMN "descriptionEn",
DROP COLUMN "instructionsEn",
DROP COLUMN "nameEn",
ADD COLUMN     "generationRequestId" INTEGER;

-- CreateTable
CREATE TABLE "GenerationRequest" (
    "id" SERIAL NOT NULL,
    "inputHash" TEXT NOT NULL,
    "locale" TEXT NOT NULL DEFAULT 'en',
    "region" TEXT,
    "params" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GenerationRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GenerationRequestIngredient" (
    "requestId" INTEGER NOT NULL,
    "ingredientId" INTEGER NOT NULL,

    CONSTRAINT "GenerationRequestIngredient_pkey" PRIMARY KEY ("requestId","ingredientId")
);

-- CreateIndex
CREATE UNIQUE INDEX "GenerationRequest_inputHash_key" ON "GenerationRequest"("inputHash");

-- CreateIndex
CREATE INDEX "GenerationRequest_createdAt_idx" ON "GenerationRequest"("createdAt");

-- CreateIndex
CREATE INDEX "GenerationRequest_locale_idx" ON "GenerationRequest"("locale");

-- CreateIndex
CREATE INDEX "GenerationRequestIngredient_ingredientId_idx" ON "GenerationRequestIngredient"("ingredientId");

-- CreateIndex
CREATE INDEX "Recipe_generationRequestId_idx" ON "Recipe"("generationRequestId");

-- CreateIndex
CREATE INDEX "Recipe_generationIngredientId_idx" ON "Recipe"("generationIngredientId");

-- AddForeignKey
ALTER TABLE "Recipe" ADD CONSTRAINT "Recipe_generationRequestId_fkey" FOREIGN KEY ("generationRequestId") REFERENCES "GenerationRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecipeIngredient" ADD CONSTRAINT "RecipeIngredient_recipeId_fkey" FOREIGN KEY ("recipeId") REFERENCES "Recipe"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Review" ADD CONSTRAINT "Review_recipeId_fkey" FOREIGN KEY ("recipeId") REFERENCES "Recipe"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GenerationRequestIngredient" ADD CONSTRAINT "GenerationRequestIngredient_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "GenerationRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GenerationRequestIngredient" ADD CONSTRAINT "GenerationRequestIngredient_ingredientId_fkey" FOREIGN KEY ("ingredientId") REFERENCES "Ingredient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
