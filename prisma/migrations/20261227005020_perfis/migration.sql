-- O Prisma escreve DEFAULT [], que o SQLite lê como texto vazio. Corrigido à mão para '[]'.
-- AlterTable
ALTER TABLE "fact_bank_items" ADD COLUMN "endedOn" TEXT;
ALTER TABLE "fact_bank_items" ADD COLUMN "metric" TEXT;
ALTER TABLE "fact_bank_items" ADD COLUMN "organization" TEXT;
ALTER TABLE "fact_bank_items" ADD COLUMN "startedOn" TEXT;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_profiles" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "headline" TEXT,
    "baseResume" TEXT,
    "skills" JSONB NOT NULL DEFAULT '[]',
    "searchQueries" JSONB NOT NULL DEFAULT '[]',
    "dealbreakers" JSONB NOT NULL DEFAULT '[]',
    "regimes" JSONB NOT NULL DEFAULT '[]',
    "workModes" JSONB NOT NULL DEFAULT '[]',
    "location" TEXT,
    "defaultCurrency" TEXT NOT NULL DEFAULT 'BRL',
    "salaryMinCents" INTEGER,
    "salaryCurrency" TEXT,
    "hourlyRateMinCents" INTEGER,
    "hourlyRateCurrency" TEXT,
    "cutoff" INTEGER NOT NULL DEFAULT 70,
    "sample" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_profiles" ("baseResume", "createdAt", "cutoff", "dealbreakers", "headline", "hourlyRateCurrency", "hourlyRateMinCents", "id", "name", "salaryCurrency", "salaryMinCents", "sample", "searchQueries", "skills", "updatedAt") SELECT "baseResume", "createdAt", "cutoff", "dealbreakers", "headline", "hourlyRateCurrency", "hourlyRateMinCents", "id", "name", "salaryCurrency", "salaryMinCents", "sample", "searchQueries", "skills", "updatedAt" FROM "profiles";
DROP TABLE "profiles";
ALTER TABLE "new_profiles" RENAME TO "profiles";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
