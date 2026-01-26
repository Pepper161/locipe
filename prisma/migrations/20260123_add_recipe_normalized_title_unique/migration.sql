-- Add normalizedTitle column for dedupe
ALTER TABLE "Recipe" ADD COLUMN "normalizedTitle" TEXT NOT NULL DEFAULT '';

-- Backfill from existing names
UPDATE "Recipe"
SET "normalizedTitle" = regexp_replace(lower("name"), '[^a-z0-9]+', '', 'g');

-- Fallback for empty normalizedTitle to avoid unique constraint issues
UPDATE "Recipe"
SET "normalizedTitle" = 't_' || substring(CAST("id" AS text), 1, 8)
WHERE "normalizedTitle" = '';

-- Prevent duplicates per generation ingredient
ALTER TABLE "Recipe"
ADD CONSTRAINT "Recipe_generationIngredientId_normalizedTitle_key"
UNIQUE ("generationIngredientId", "normalizedTitle");

-- Duplicate check (for manual review before/after migration)
-- SELECT "generationIngredientId", "normalizedTitle", COUNT(*)
-- FROM "Recipe"
-- GROUP BY "generationIngredientId", "normalizedTitle"
-- HAVING COUNT(*) > 1;
