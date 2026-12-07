-- AlterTable
ALTER TABLE "AppSettings"
ADD COLUMN     "automationPaused" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "minExperience" DOUBLE PRECISION,
ADD COLUMN     "minSalary" INTEGER,
ADD COLUMN     "preferredCompanies" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "preferredTechnologies" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "targetJobTitles" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "theme" TEXT NOT NULL DEFAULT 'modern-light',
ADD COLUMN     "workMode" TEXT NOT NULL DEFAULT 'ANY';

-- Backfill existing rows with branded defaults where appropriate
UPDATE "AppSettings"
SET "theme" = 'modern-light'
WHERE "theme" IS NULL OR "theme" = '';

UPDATE "AppSettings"
SET "locationPriority" = ARRAY['Remote', 'Hybrid', 'On-site']::TEXT[]
WHERE "locationPriority" = ARRAY['Mohali', 'Remote', 'Hybrid']::TEXT[];
