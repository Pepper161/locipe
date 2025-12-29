-- Track which ingredient triggered draft generation
ALTER TABLE "Recipe"
ADD COLUMN "generationIngredientId" INTEGER;

ALTER TABLE "Recipe"
ADD CONSTRAINT "Recipe_generationIngredientId_fkey"
FOREIGN KEY ("generationIngredientId") REFERENCES "Ingredient"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "Recipe_generationIngredientId_idx" ON "Recipe"("generationIngredientId");