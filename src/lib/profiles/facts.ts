import type { FactBankItem } from "../../generated/prisma/client.ts";
import type { Db } from "../db/client.ts";
import { parseFact } from "./input.ts";
import type { Fact } from "./types.ts";

export const toFact = (row: FactBankItem): Fact => ({
  id: row.id,
  category: row.category,
  claim: row.claim,
  detail: row.detail,
  metric: row.metric,
  organization: row.organization,
  start: row.startedOn,
  end: row.endedOn,
  origin: row.origin,
  verifiedAt: row.verifiedAt?.toISOString() ?? null,
});

/** Quem escreveu foi a pessoa, então o fato já nasce conferido. O extraído de currículo, não. */
export async function addFact(db: Db, profileId: string, input: unknown): Promise<void> {
  await db.factBankItem.create({ data: { ...parseFact(input), profileId, verifiedAt: new Date() } });
}

/** Corrigir também é conferir. */
export async function saveFact(db: Db, id: string, input: unknown): Promise<void> {
  await db.factBankItem.update({ where: { id }, data: { ...parseFact(input), verifiedAt: new Date() } });
}

export async function verifyFact(db: Db, id: string): Promise<void> {
  await db.factBankItem.update({ where: { id }, data: { verifiedAt: new Date() } });
}

/** Só os que a pessoa tinha na tela: um fato que chegou depois continua a conferir. */
export async function verifyFacts(db: Db, profileId: string, ids: string[]): Promise<void> {
  await db.factBankItem.updateMany({ where: { profileId, id: { in: ids }, verifiedAt: null }, data: { verifiedAt: new Date() } });
}

export async function deleteFact(db: Db, id: string): Promise<void> {
  await db.factBankItem.delete({ where: { id } });
}

/** O fato em uma linha, com o número que ele prova. */
export const factText = ({ claim, metric }: { claim: string; metric: string | null }) => (metric && !claim.includes(metric) ? `${claim} (${metric})` : claim);
