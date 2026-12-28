-- Só para Postgres criado antes de a Prospecção virar outro produto: `npm run db -- --tirar-prospeccao`.
-- No SQLite quem faz isto é a migração 20261228010000_so_carreira. Pode rodar mais de uma vez.
BEGIN;

DROP TABLE IF EXISTS "messages", "conversations", "page_visits", "pages", "page_templates",
    "charges", "lead_searches", "leads", "offers", "pilot_runs";

DELETE FROM "settings" WHERE "key" = 'offer.active'
    OR "key" LIKE 'pages.%'
    OR "key" LIKE 'pilot.%'
    OR "key" LIKE 'prospecting.%'
    OR "key" LIKE 'whatsapp.%'
    OR "key" LIKE 'payments.%';

-- O Postgres não tira valor de um tipo: troca-se o tipo. O custo antigo fica no extrato, sob um nome só.
ALTER TYPE "LlmTask" RENAME TO "LlmTask_antigo";
CREATE TYPE "LlmTask" AS ENUM ('triage', 'extraction', 'material', 'agent', 'outreach');
ALTER TABLE "triage_logs" ALTER COLUMN "task" DROP DEFAULT;
ALTER TABLE "triage_logs" ALTER COLUMN "task" TYPE "LlmTask" USING (
    CASE WHEN "task"::text IN ('offer', 'page', 'reply') THEN 'outreach' ELSE "task"::text END
)::"LlmTask";
ALTER TABLE "triage_logs" ALTER COLUMN "task" SET DEFAULT 'triage';
DROP TYPE "LlmTask_antigo";

-- "view" era a rolagem das páginas de venda. O dossiê só conta abertura e clique.
DELETE FROM "dossier_visits" WHERE "kind"::text = 'view';
ALTER TYPE "VisitKind" RENAME TO "VisitKind_antigo";
CREATE TYPE "VisitKind" AS ENUM ('open', 'click');
ALTER TABLE "dossier_visits" ALTER COLUMN "kind" TYPE "VisitKind" USING "kind"::text::"VisitKind";
DROP TYPE "VisitKind_antigo";

DROP TYPE IF EXISTS "OfferKind", "Billing", "LeadStage", "Direction", "MessageStatus", "ReplyMode", "ChargeStatus";

COMMIT;
