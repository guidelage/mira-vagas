-- Quantas vezes a chamada esperou e tentou de novo, e se ela fez o trabalho de outra IA.
ALTER TABLE "triage_logs" ADD COLUMN "retries" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "triage_logs" ADD COLUMN "fallbackFrom" TEXT;
ALTER TABLE "triage_logs" ADD COLUMN "fallbackReason" TEXT;
