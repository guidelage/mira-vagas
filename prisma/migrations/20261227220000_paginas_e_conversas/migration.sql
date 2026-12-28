-- AlterTable
ALTER TABLE "feedback_evals" ADD COLUMN "score" INTEGER;

-- CreateTable
CREATE TABLE "page_templates" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "html" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "pages" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "leadId" TEXT,
    "offerId" TEXT,
    "template" TEXT NOT NULL,
    "templateName" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "html" TEXT NOT NULL,
    "rewritten" BOOLEAN NOT NULL DEFAULT false,
    "slug" TEXT NOT NULL,
    "publicUrl" TEXT,
    "publishedAt" DATETIME,
    "tracked" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "pages_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "leads" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "pages_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "offers" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "page_visits" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "pageId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "session" TEXT NOT NULL,
    "target" TEXT,
    "at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "externalId" TEXT,
    CONSTRAINT "page_visits_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "pages" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "conversations" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "leadId" TEXT,
    "phone" TEXT NOT NULL,
    "phoneKey" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "draft" TEXT,
    "unread" INTEGER NOT NULL DEFAULT 0,
    "lastMessageAt" DATETIME,
    "lastInboundAt" DATETIME,
    "optedOutAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "conversations_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "leads" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "messages" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "conversationId" TEXT NOT NULL,
    "direction" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "externalId" TEXT,
    "cold" BOOLEAN NOT NULL DEFAULT false,
    "test" BOOLEAN NOT NULL DEFAULT false,
    "error" TEXT,
    "at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "messages_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "conversations" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- Só acrescenta coluna: refazer as duas tabelas, como o Prisma sugere, não é preciso.
ALTER TABLE "triage_logs" ADD COLUMN "items" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "opportunities" ADD COLUMN "scoredById" TEXT REFERENCES "triage_logs" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "opportunities_scoredById_idx" ON "opportunities"("scoredById");

-- O que já tinha nota aponta para a chamada que a deu, e o voto guarda a nota que julgou.
UPDATE "opportunities" SET "scoredById" = (
    SELECT "id" FROM "triage_logs" WHERE "triage_logs"."opportunityId" = "opportunities"."id" AND "status" = 'ok' AND "task" = 'triage' ORDER BY "createdAt" DESC LIMIT 1
) WHERE "score" IS NOT NULL;
UPDATE "feedback_evals" SET "score" = (SELECT "score" FROM "triage_logs" WHERE "triage_logs"."id" = "feedback_evals"."triageLogId");

-- CreateIndex
CREATE UNIQUE INDEX "pages_slug_key" ON "pages"("slug");

-- CreateIndex
CREATE INDEX "pages_leadId_updatedAt_idx" ON "pages"("leadId", "updatedAt");

-- CreateIndex
CREATE INDEX "pages_offerId_idx" ON "pages"("offerId");

-- CreateIndex
CREATE UNIQUE INDEX "page_visits_externalId_key" ON "page_visits"("externalId");

-- CreateIndex
CREATE INDEX "page_visits_pageId_at_idx" ON "page_visits"("pageId", "at");

-- CreateIndex
CREATE UNIQUE INDEX "conversations_phoneKey_key" ON "conversations"("phoneKey");

-- CreateIndex
CREATE INDEX "conversations_leadId_idx" ON "conversations"("leadId");

-- CreateIndex
CREATE INDEX "conversations_lastMessageAt_idx" ON "conversations"("lastMessageAt");

-- CreateIndex
CREATE UNIQUE INDEX "messages_externalId_key" ON "messages"("externalId");

-- CreateIndex
CREATE INDEX "messages_conversationId_at_idx" ON "messages"("conversationId", "at");

-- CreateIndex
CREATE INDEX "messages_cold_at_idx" ON "messages"("cold", "at");
