import type { Db } from "../db/client.ts";
import { inFocus } from "./focus.ts";
import { loadScreen, payOf, SCREENED } from "./screen.ts";
import type { BoardStage } from "./stages.ts";
import type { Pay, Track } from "./types.ts";

/*
 * Guardar o que a pessoa não quer mais acompanhar. Não é voto: não ensina nada à IA nem entra na
 * precisão. A etapa fica como estava, e restaurar volta para ela.
 */

export interface Archived {
  id: string;
  track: Track;
  title: string;
  company: string | null;
  url: string | null;
  pay: Pay | null;
  score: number | null;
  stage: BoardStage;
  archivedAt: string;
}

/** Da guardada por último para a mais antiga. */
export async function loadArchived(db: Db, profileId: string): Promise<Archived[]> {
  const rows = await db.opportunity.findMany({
    where: { ...inFocus(profileId), archivedAt: { not: null }, stage: { not: "dismissed" } },
    orderBy: [{ archivedAt: "desc" }, { id: "desc" }],
    select: { ...SCREENED, track: true, archivedAt: true },
  });
  return rows.map((row) => ({
    id: row.id, track: row.track, title: row.title, company: row.company, url: row.url, pay: payOf(row), score: row.score, stage: row.stage as BoardStage,
    archivedAt: (row.archivedAt ?? new Date()).toISOString(),
  }));
}

export async function archive(db: Db, id: string): Promise<void> {
  await db.opportunity.update({ where: { id }, data: { archivedAt: new Date() } });
}

/** Volta à etapa em que estava. Falso quando uma regra do perfil, a lista negra ou a idade ainda a escondem. */
export async function restore(db: Db, id: string): Promise<boolean> {
  const row = await db.opportunity.update({ where: { id }, data: { archivedAt: null }, select: { ...SCREENED, profileId: true } });
  return (await loadScreen(db, row.profileId))([row]).shown.length > 0;
}
