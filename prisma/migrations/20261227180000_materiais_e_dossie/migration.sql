-- Nome e contato que abrem o currículo e o dossiê.
ALTER TABLE "profiles" ADD COLUMN "fullName" TEXT;
ALTER TABLE "profiles" ADD COLUMN "contact" TEXT;

-- Material sob medida: idioma, assunto, perguntas para a conversa e a página no ar.
ALTER TABLE "generated_materials" ADD COLUMN "subject" TEXT;
ALTER TABLE "generated_materials" ADD COLUMN "language" TEXT;
ALTER TABLE "generated_materials" ADD COLUMN "questions" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "generated_materials" ADD COLUMN "publicUrl" TEXT;
ALTER TABLE "generated_materials" ADD COLUMN "publishedAt" DATETIME;
ALTER TABLE "generated_materials" ADD COLUMN "tracked" BOOLEAN NOT NULL DEFAULT false;

-- Aberturas e cliques do dossiê.
CREATE TABLE "dossier_visits" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "materialId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "session" TEXT NOT NULL,
    "target" TEXT,
    "at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "externalId" TEXT,
    CONSTRAINT "dossier_visits_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "generated_materials" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "dossier_visits_externalId_key" ON "dossier_visits"("externalId");
CREATE INDEX "dossier_visits_materialId_at_idx" ON "dossier_visits"("materialId", "at");
