-- O Prisma recriaria a tabela inteira. Uma coluna com valor padrão não precisa
-- disso, e assim nenhuma linha nem o vínculo dos 👍/👎 com a triagem é tocado.
ALTER TABLE "triage_logs" ADD COLUMN "task" TEXT NOT NULL DEFAULT 'triage';
