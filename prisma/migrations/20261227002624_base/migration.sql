-- CreateTable
CREATE TABLE "profiles" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "headline" TEXT,
    "baseResume" TEXT,
    "skills" JSONB NOT NULL DEFAULT [],
    "searchQueries" JSONB NOT NULL DEFAULT [],
    "dealbreakers" JSONB NOT NULL DEFAULT [],
    "salaryMinCents" INTEGER,
    "salaryCurrency" TEXT,
    "hourlyRateMinCents" INTEGER,
    "hourlyRateCurrency" TEXT,
    "cutoff" INTEGER NOT NULL DEFAULT 70,
    "sample" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "fact_bank_items" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "profileId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "claim" TEXT NOT NULL,
    "detail" TEXT NOT NULL,
    "origin" TEXT,
    "verifiedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "fact_bank_items_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profiles" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "opportunities" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "profileId" TEXT NOT NULL,
    "collectorRunId" TEXT,
    "track" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "company" TEXT,
    "location" TEXT,
    "engagement" TEXT,
    "description" TEXT,
    "source" TEXT NOT NULL,
    "url" TEXT,
    "canonicalUrl" TEXT,
    "dedupeHash" TEXT NOT NULL,
    "payCents" INTEGER,
    "payCurrency" TEXT,
    "payPeriod" TEXT,
    "publishedAt" DATETIME NOT NULL,
    "deadline" DATETIME,
    "collectedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "score" INTEGER,
    "evidence" JSONB NOT NULL DEFAULT [],
    "redFlags" JSONB NOT NULL DEFAULT [],
    "stage" TEXT NOT NULL DEFAULT 'found',
    "stageChangedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "opportunities_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profiles" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "opportunities_collectorRunId_fkey" FOREIGN KEY ("collectorRunId") REFERENCES "collector_runs" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "collector_runs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "profileId" TEXT NOT NULL,
    "collector" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'running',
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" DATETIME,
    "found" INTEGER NOT NULL DEFAULT 0,
    "inserted" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    CONSTRAINT "collector_runs_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profiles" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "triage_logs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "profileId" TEXT,
    "opportunityId" TEXT,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "promptVersion" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "score" INTEGER,
    "tokensIn" INTEGER NOT NULL DEFAULT 0,
    "tokensOut" INTEGER NOT NULL DEFAULT 0,
    "costMicroUsd" INTEGER NOT NULL DEFAULT 0,
    "latencyMs" INTEGER,
    "error" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "triage_logs_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profiles" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "triage_logs_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "opportunities" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "feedback_evals" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "opportunityId" TEXT NOT NULL,
    "triageLogId" TEXT,
    "vote" TEXT NOT NULL,
    "reason" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "feedback_evals_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "opportunities" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "feedback_evals_triageLogId_fkey" FOREIGN KEY ("triageLogId") REFERENCES "triage_logs" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "generated_materials" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "profileId" TEXT NOT NULL,
    "opportunityId" TEXT,
    "kind" TEXT NOT NULL,
    "channel" TEXT,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "content" TEXT NOT NULL DEFAULT '',
    "sentences" JSONB NOT NULL DEFAULT [],
    "atsScore" INTEGER,
    "slug" TEXT,
    "provider" TEXT,
    "model" TEXT,
    "promptVersion" TEXT,
    "tokensIn" INTEGER NOT NULL DEFAULT 0,
    "tokensOut" INTEGER NOT NULL DEFAULT 0,
    "costMicroUsd" INTEGER NOT NULL DEFAULT 0,
    "latencyMs" INTEGER,
    "error" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "approvedAt" DATETIME,
    "sentAt" DATETIME,
    CONSTRAINT "generated_materials_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profiles" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "generated_materials_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "opportunities" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "settings" (
    "key" TEXT NOT NULL PRIMARY KEY,
    "value" TEXT NOT NULL,
    "encrypted" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE INDEX "fact_bank_items_profileId_category_idx" ON "fact_bank_items"("profileId", "category");

-- CreateIndex
CREATE INDEX "opportunities_profileId_stage_score_idx" ON "opportunities"("profileId", "stage", "score");

-- CreateIndex
CREATE INDEX "opportunities_collectorRunId_idx" ON "opportunities"("collectorRunId");

-- CreateIndex
CREATE UNIQUE INDEX "opportunities_profileId_canonicalUrl_key" ON "opportunities"("profileId", "canonicalUrl");

-- CreateIndex
CREATE UNIQUE INDEX "opportunities_profileId_dedupeHash_key" ON "opportunities"("profileId", "dedupeHash");

-- CreateIndex
CREATE INDEX "collector_runs_profileId_source_startedAt_idx" ON "collector_runs"("profileId", "source", "startedAt");

-- CreateIndex
CREATE INDEX "triage_logs_opportunityId_createdAt_idx" ON "triage_logs"("opportunityId", "createdAt");

-- CreateIndex
CREATE INDEX "triage_logs_profileId_createdAt_idx" ON "triage_logs"("profileId", "createdAt");

-- CreateIndex
CREATE INDEX "triage_logs_createdAt_idx" ON "triage_logs"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "feedback_evals_opportunityId_key" ON "feedback_evals"("opportunityId");

-- CreateIndex
CREATE INDEX "feedback_evals_triageLogId_idx" ON "feedback_evals"("triageLogId");

-- CreateIndex
CREATE UNIQUE INDEX "generated_materials_slug_key" ON "generated_materials"("slug");

-- CreateIndex
CREATE INDEX "generated_materials_profileId_status_updatedAt_idx" ON "generated_materials"("profileId", "status", "updatedAt");

-- CreateIndex
CREATE INDEX "generated_materials_opportunityId_idx" ON "generated_materials"("opportunityId");
