-- AlterTable
ALTER TABLE "profiles" ADD COLUMN "focus" TEXT NOT NULL DEFAULT 'both';

-- Quem só aceitava o vínculo "Freela" já tinha dito o que procura.
UPDATE "profiles" SET "focus" = 'gig' WHERE "regimes" = '["freelance"]';
