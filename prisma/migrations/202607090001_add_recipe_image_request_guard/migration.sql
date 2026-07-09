-- Add lightweight guards for recipe image generation without changing existing image status values.
ALTER TABLE "Recipe"
ADD COLUMN "imageRequestedAt" TIMESTAMP(3),
ADD COLUMN "imageRequestCount" INTEGER NOT NULL DEFAULT 0;

CREATE INDEX "Recipe_imageStatus_imageRequestedAt_idx" ON "Recipe"("imageStatus", "imageRequestedAt");
