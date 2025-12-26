-- Add content status enum for official vs draft content
CREATE TYPE "ContentStatus" AS ENUM ('OFFICIAL', 'DRAFT');

-- Ingredient: mark content status
ALTER TABLE "Ingredient"
ADD COLUMN "status" "ContentStatus" NOT NULL DEFAULT 'OFFICIAL';

-- Recipe: status, generation metadata, and future image prompt text
ALTER TABLE "Recipe"
ADD COLUMN "status" "ContentStatus" NOT NULL DEFAULT 'OFFICIAL',
ADD COLUMN "generationMetadata" JSONB,
ADD COLUMN "imagePrompt" TEXT;
