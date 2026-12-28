-- AlterTable
ALTER TABLE "offers" ADD COLUMN "floorCents" INTEGER;
ALTER TABLE "offers" ADD COLUMN "mode" TEXT NOT NULL DEFAULT 'draft';
ALTER TABLE "offers" ADD COLUMN "piloted" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "offers" ADD COLUMN "places" JSONB NOT NULL DEFAULT '[]';

-- AlterTable
ALTER TABLE "conversations" ADD COLUMN "mode" TEXT;
ALTER TABLE "conversations" ADD COLUMN "draftByAi" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "conversations" ADD COLUMN "handoffAt" DATETIME;
ALTER TABLE "conversations" ADD COLUMN "handoffReason" TEXT;
ALTER TABLE "conversations" ADD COLUMN "answering" TEXT;
ALTER TABLE "conversations" ADD COLUMN "answeringAt" DATETIME;

-- AlterTable
ALTER TABLE "messages" ADD COLUMN "byAi" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "charges" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "token" TEXT NOT NULL,
    "leadId" TEXT,
    "clientName" TEXT,
    "title" TEXT NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "currency" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "externalId" TEXT,
    "payUrl" TEXT,
    "pixCode" TEXT,
    "language" TEXT NOT NULL DEFAULT 'pt-BR',
    "status" TEXT NOT NULL DEFAULT 'open',
    "paidAt" DATETIME,
    "paidByHand" BOOLEAN NOT NULL DEFAULT false,
    "refundedAt" DATETIME,
    "checkedAt" DATETIME,
    "expiresAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "charges_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "leads" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "pilot_runs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" DATETIME,
    "scheduled" BOOLEAN NOT NULL DEFAULT false,
    "found" INTEGER NOT NULL DEFAULT 0,
    "prepared" INTEGER NOT NULL DEFAULT 0,
    "sent" INTEGER NOT NULL DEFAULT 0,
    "answered" INTEGER NOT NULL DEFAULT 0,
    "lines" JSONB NOT NULL DEFAULT '[]'
);

-- CreateTable
CREATE TABLE "imported_skills" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "charges_token_key" ON "charges"("token");

-- CreateIndex
CREATE INDEX "charges_status_createdAt_idx" ON "charges"("status", "createdAt");

-- CreateIndex
CREATE INDEX "charges_leadId_idx" ON "charges"("leadId");

-- CreateIndex
CREATE INDEX "charges_provider_externalId_idx" ON "charges"("provider", "externalId");

-- CreateIndex
CREATE INDEX "pilot_runs_startedAt_idx" ON "pilot_runs"("startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "imported_skills_slug_key" ON "imported_skills"("slug");
