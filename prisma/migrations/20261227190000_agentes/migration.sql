-- AlterTable
ALTER TABLE "triage_logs" ADD COLUMN "agent" TEXT;
ALTER TABLE "triage_logs" ADD COLUMN "note" TEXT;

-- CreateTable
CREATE TABLE "agent_keys" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "prefix" TEXT NOT NULL,
    "level" TEXT NOT NULL DEFAULT 'work',
    "calls" INTEGER NOT NULL DEFAULT 0,
    "lastUsedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE UNIQUE INDEX "agent_keys_hash_key" ON "agent_keys"("hash");

