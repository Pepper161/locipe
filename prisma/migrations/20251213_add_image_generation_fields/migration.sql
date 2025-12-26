-- Image generation lifecycle support
CREATE TYPE "ImageStatus" AS ENUM ('NONE', 'PENDING', 'READY', 'FAILED');

ALTER TABLE "Recipe"
ADD COLUMN "imageStatus" "ImageStatus" NOT NULL DEFAULT 'NONE',
ADD COLUMN "imageError" TEXT,
ADD COLUMN "imageGeneratedAt" TIMESTAMP(3);
