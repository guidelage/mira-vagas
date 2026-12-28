-- AlterTable
ALTER TABLE "leads" ADD COLUMN "enrichedAt" DATETIME;

-- AlterTable
ALTER TABLE "pages" ADD COLUMN "variant" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "pages" ADD COLUMN "content" JSONB NOT NULL DEFAULT '{}';
ALTER TABLE "pages" ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 0;

-- A proposta virou o sistema sob medida. As páginas se refazem na próxima abertura.
UPDATE "pages" SET "template" = 'sistema', "templateName" = 'Sistema sob medida' WHERE "template" = 'proposta';
UPDATE "settings" SET "value" = 'sistema' WHERE "key" LIKE 'pages.template.%' AND "value" = 'proposta';
