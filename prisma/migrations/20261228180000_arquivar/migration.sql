-- A oportunidade que a pessoa guardou. A etapa não muda: restaurar volta para onde estava.
ALTER TABLE "opportunities" ADD COLUMN "archivedAt" DATETIME;
