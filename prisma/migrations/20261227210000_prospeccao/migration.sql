-- CreateTable
CREATE TABLE "offers" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "summary" TEXT,
    "priceCents" INTEGER,
    "currency" TEXT NOT NULL DEFAULT 'BRL',
    "billing" TEXT NOT NULL DEFAULT 'once',
    "audience" TEXT,
    "pitch" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "leads" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "offerId" TEXT,
    "name" TEXT NOT NULL,
    "niche" TEXT,
    "category" TEXT,
    "address" TEXT,
    "city" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "latitude" REAL,
    "longitude" REAL,
    "phone" TEXT,
    "whatsapp" TEXT,
    "website" TEXT,
    "social" JSONB NOT NULL DEFAULT '[]',
    "rating" REAL,
    "reviews" INTEGER,
    "mapUrl" TEXT,
    "sources" JSONB NOT NULL DEFAULT '[]',
    "externalIds" JSONB NOT NULL DEFAULT '[]',
    "dedupeKey" TEXT NOT NULL,
    "stage" TEXT NOT NULL DEFAULT 'candidate',
    "stageChangedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dealCents" INTEGER,
    "dealCurrency" TEXT,
    "dealBilling" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "leads_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "offers" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "lead_searches" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "offerId" TEXT NOT NULL,
    "niche" TEXT NOT NULL,
    "place" TEXT NOT NULL,
    "onlyNoSite" BOOLEAN NOT NULL DEFAULT true,
    "placeName" TEXT,
    "sources" JSONB NOT NULL DEFAULT '[]',
    "found" INTEGER NOT NULL DEFAULT 0,
    "inserted" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "lead_searches_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "offers" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "leads_offerId_stage_idx" ON "leads"("offerId", "stage");

-- CreateIndex
CREATE INDEX "leads_stage_idx" ON "leads"("stage");

-- CreateIndex
CREATE UNIQUE INDEX "leads_offerId_dedupeKey_key" ON "leads"("offerId", "dedupeKey");

-- CreateIndex
CREATE INDEX "lead_searches_offerId_createdAt_idx" ON "lead_searches"("offerId", "createdAt");

