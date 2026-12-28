-- A Prospecção virou outro produto. Saem as tabelas dela, das que dependem para as que são citadas.
DROP TABLE "messages";
DROP TABLE "conversations";
DROP TABLE "page_visits";
DROP TABLE "pages";
DROP TABLE "page_templates";
DROP TABLE "charges";
DROP TABLE "lead_searches";
DROP TABLE "leads";
DROP TABLE "offers";
DROP TABLE "pilot_runs";

-- E as configurações dela, chaves de terceiros inclusive. As de IA, Cloudflare, Reddit e perfil ficam.
DELETE FROM "settings" WHERE "key" = 'offer.active'
    OR "key" LIKE 'pages.%'
    OR "key" LIKE 'pilot.%'
    OR "key" LIKE 'prospecting.%'
    OR "key" LIKE 'whatsapp.%'
    OR "key" LIKE 'payments.%';

-- O custo do que ela gastou continua no extrato, sob um nome só.
UPDATE "triage_logs" SET "task" = 'outreach' WHERE "task" IN ('offer', 'page', 'reply');
