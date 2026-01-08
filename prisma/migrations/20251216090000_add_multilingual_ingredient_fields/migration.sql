-- Add multilingual fields to Ingredient.
ALTER TABLE "Ingredient"
ADD COLUMN "nameEn" TEXT NOT NULL DEFAULT '',
ADD COLUMN "nameJa" TEXT NOT NULL DEFAULT '';

-- Backfill new fields from existing data.
UPDATE "Ingredient"
SET "nameEn" = CASE
  WHEN "nameEn" = '' THEN "name"
  ELSE "nameEn"
END;

UPDATE "Ingredient"
SET "nameJa" = COALESCE(
  NULLIF("nameJa", ''),
  (
    SELECT alias
    FROM unnest(COALESCE("aliases", ARRAY[]::text[])) AS alias
    WHERE alias ~ U&'[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9faf]'
    LIMIT 1
  ),
  ''
);
