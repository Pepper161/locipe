-- AlterTable
ALTER TABLE "Ingredient" ADD COLUMN     "imageError" TEXT,
ADD COLUMN     "imageGeneratedAt" TIMESTAMP(3),
ADD COLUMN     "imagePrompt" TEXT,
ADD COLUMN     "imageStatus" "ImageStatus" NOT NULL DEFAULT 'NONE';
