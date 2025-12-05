-- Add multilingual columns to Recipe
ALTER TABLE "Recipe"
ADD COLUMN "nameEn" TEXT NOT NULL DEFAULT '',
ADD COLUMN "nameJa" TEXT NOT NULL DEFAULT '',
ADD COLUMN "descriptionEn" TEXT,
ADD COLUMN "descriptionJa" TEXT,
ADD COLUMN "instructionsEn" TEXT NOT NULL DEFAULT '',
ADD COLUMN "instructionsJa" TEXT NOT NULL DEFAULT '';

-- Backfill newly added columns from existing single-language fields
UPDATE "Recipe"
SET
  "nameJa" = COALESCE(NULLIF("name", ''), "nameJa"),
  "descriptionJa" = COALESCE("description", "descriptionJa"),
  "instructionsJa" = COALESCE(NULLIF("instructions", ''), "instructionsJa"),
  "nameEn" = COALESCE(NULLIF("nameEn", ''), COALESCE("name", '')),
  "descriptionEn" = COALESCE("descriptionEn", "description"),
  "instructionsEn" = COALESCE(NULLIF("instructionsEn", ''), COALESCE("instructions", ''));
