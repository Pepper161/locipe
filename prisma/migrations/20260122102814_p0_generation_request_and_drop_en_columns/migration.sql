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

-- Backfill localized fields before dropping English columns
UPDATE "Ingredient"
SET "nameJa" = COALESCE(NULLIF("nameJa", ''), "name")
WHERE ("nameJa" IS NULL OR "nameJa" = '');

UPDATE "Ingredient"
SET "name" = COALESCE(NULLIF("nameEn", ''), "name")
WHERE "nameEn" IS NOT NULL;

UPDATE "Recipe"
SET "nameJa" = COALESCE(NULLIF("nameJa", ''), "name"),
    "descriptionJa" = COALESCE("descriptionJa", "description"),
    "instructionsJa" = COALESCE(NULLIF("instructionsJa", ''), "instructions")
WHERE ("nameJa" IS NULL OR "nameJa" = '')
   OR "descriptionJa" IS NULL
   OR "instructionsJa" IS NULL
   OR "instructionsJa" = '';

UPDATE "Recipe"
SET "name" = COALESCE(NULLIF("nameEn", ''), "name"),
    "description" = COALESCE(NULLIF("descriptionEn", ''), "description"),
    "instructions" = COALESCE(NULLIF("instructionsEn", ''), "instructions")
WHERE "nameEn" IS NOT NULL
   OR "descriptionEn" IS NOT NULL
   OR "instructionsEn" IS NOT NULL;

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
