import type { Db } from "../db/client.ts";
import { blocker, loadBlocklist } from "./blocklist.ts";
import { inFocus } from "./focus.ts";
import { STAGES, type BoardItem, type BoardStage } from "./stages.ts";
import { loadFacts, toOpportunity, withDetails } from "./today.ts";

export async function loadBoard(db: Db, profileId: string): Promise<BoardItem[]> {
  const [blocklist, facts, rows] = await Promise.all([
    loadBlocklist(db),
    loadFacts(db, profileId),
    db.opportunity.findMany({ where: { ...inFocus(profileId), stage: { in: [...STAGES] } }, include: withDetails }),
  ]);
  const blocked = blocker(blocklist);
  return rows
    .filter((row) => !blocked(row))
    .map((row) => ({ ...toOpportunity(row, facts), stage: row.stage as BoardStage, since: row.stageChangedAt.toISOString() }));
}

/**
 * A pessoa move para onde quiser. `since` só vem ao desfazer, para a oportunidade
 * voltar com os dias parados que tinha.
 */
export async function moveTo(db: Db, id: string, stage: unknown, since: unknown = null): Promise<void> {
  const target = STAGES.find((option) => option === stage);
  const stageChangedAt = since === null ? new Date() : new Date(String(since));
  if (!target || !(stageChangedAt.getTime() <= Date.now())) throw new TypeError("Etapa ou data inválida.");
  await db.opportunity.update({ where: { id }, data: { stage: target, stageChangedAt } });
}

/**
 * O que o MiraVagas faz também move o card: dar nota, gerar material, enviar. Só para a
 * frente. Gerar o currículo de novo não tira a oportunidade da entrevista, e o que
 * foi descartado continua descartado.
 */
export async function advanceTo(db: Db, id: string, stage: BoardStage): Promise<void> {
  await db.opportunity.updateMany({
    where: { id, stage: { in: STAGES.slice(0, STAGES.indexOf(stage)) } },
    data: { stage, stageChangedAt: new Date() },
  });
}
