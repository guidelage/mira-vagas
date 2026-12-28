-- O que a pessoa ensinou com os votos, e a idade máxima do anúncio.
-- 30 dias era o limite fixo da coleta: quem já usa continua igual.
ALTER TABLE "profiles" ADD COLUMN "learned" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "profiles" ADD COLUMN "maxAgeDays" INTEGER DEFAULT 30;
