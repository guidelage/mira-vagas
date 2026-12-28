import type { VisitKind } from "../../generated/prisma/enums.ts";
import type { Db } from "../db/client.ts";

/* Aberturas e cliques. Nada identifica quem abriu: nem cookie, nem IP, nem navegador. */

const MAX_BODY = 400;
/** Página aberta em um painel ou programa com defeito não enche o banco. */
export const MAX_PER_SESSION = 60;
export const MAX_PER_PAGE = 20_000;

export interface VisitEvent {
  session: string;
  kind: VisitKind;
  target: string | null;
}

/** `null` se não tem a forma que a página manda. */
export function parseEvent(body: string): VisitEvent | null {
  if (body.length > MAX_BODY) return null;
  try {
    return toEvent(JSON.parse(body));
  } catch {
    return null;
  }
}

export function toEvent(value: unknown): VisitEvent | null {
  const { s, k, t } = (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;
  if (typeof s !== "string" || !/^[a-f0-9]{8,32}$/.test(s) || (k !== "open" && k !== "click")) return null;
  const target = k === "click" && typeof t === "string" ? t.replace(/[\p{Cc}\p{Cf}]/gu, "").trim().slice(0, 80) : "";
  if (k === "click" && !target) return null;
  return { session: s, kind: k, target: target || null };
}

/** `false` se o endereço não existe ou se passou do limite. */
export async function recordVisit(db: Db, slug: string, event: VisitEvent): Promise<boolean> {
  const material = await db.generatedMaterial.findUnique({ where: { slug }, select: { id: true, kind: true } });
  if (material?.kind !== "dossier") return false;
  const [mine, all] = await Promise.all([
    db.dossierVisit.count({ where: { materialId: material.id, session: event.session } }),
    db.dossierVisit.count({ where: { materialId: material.id } }),
  ]);
  if (mine >= MAX_PER_SESSION || all >= MAX_PER_PAGE) return false;
  await db.dossierVisit.create({ data: { materialId: material.id, ...event } });
  return true;
}

export interface Visits {
  opens: number;
  clicks: { target: string; total: number }[];
  first: string | null;
  last: string | null;
}

export async function loadVisits(db: Db, materialId: string): Promise<Visits> {
  const [opens, clicks, range] = await Promise.all([
    db.dossierVisit.count({ where: { materialId, kind: "open" } }),
    db.dossierVisit.groupBy({ by: ["target"], where: { materialId, kind: "click" }, _count: true }),
    db.dossierVisit.aggregate({ where: { materialId }, _min: { at: true }, _max: { at: true } }),
  ]);
  return {
    opens,
    clicks: clicks.map(({ target, _count }) => ({ target: target ?? "", total: _count })).sort((a, b) => b.total - a.total),
    first: range._min.at?.toISOString() ?? null,
    last: range._max.at?.toISOString() ?? null,
  };
}
