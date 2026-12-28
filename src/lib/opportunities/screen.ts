import type { Prisma } from "../../generated/prisma/client.ts";
import type { Db } from "../db/client.ts";
import { currentRules } from "../profiles/profiles.ts";
import { refusalsOf, refusedBy } from "../profiles/learned.ts";
import { blocker, loadBlocklist } from "./blocklist.ts";
import { sameDayKey } from "./dedupe.ts";
import type { Pay } from "./types.ts";

/*
 * O que aparece e o que fica guardado. Vagas, a contagem da barra, a Esteira e a triagem
 * passam por aqui, para os números baterem e a IA não gastar com o que ninguém vai ver.
 */

const DAY = 86_400_000;

/** As colunas que a peneira lê. */
export const SCREENED = {
  id: true, source: true, title: true, company: true, url: true, location: true, engagement: true, payCents: true, payCurrency: true, payPeriod: true, publishedAt: true, score: true, stage: true,
} satisfies Prisma.OpportunitySelect;
type Row = Prisma.OpportunityGetPayload<{ select: typeof SCREENED }>;

export const payOf = ({ payCents, payCurrency, payPeriod }: Pick<Row, "payCents" | "payCurrency" | "payPeriod">): Pay | null =>
  payCents !== null && payCurrency && payPeriod ? { amount: payCents / 100, currency: payCurrency, period: payPeriod } : null;

const keyOf = (row: Row) =>
  sameDayKey({ ...row, pay: row.payCents !== null && row.payCurrency && row.payPeriod ? { cents: row.payCents, currency: row.payCurrency, period: row.payPeriod } : null });

export interface Screened<T> {
  shown: T[];
  /** Fora por uma regra do perfil: piso, termo, nível ou lugar. */
  refused: T[];
  /** Sem nota e mais velhos do que o perfil aceita. */
  old: T[];
}

/**
 * As regras só valem para o que ainda pede decisão: o que a pessoa já levou adiante não some.
 * O anúncio que ensinou a regra fica, porque é nele que está o Desfazer.
 */
export async function loadScreen(db: Db, profileId: string, now = new Date()): Promise<<T extends Row>(rows: readonly T[]) => Screened<T>> {
  const [profile, blocklist, archived] = await Promise.all([
    db.profile.findUniqueOrThrow({ where: { id: profileId } }),
    loadBlocklist(db),
    db.opportunity.findMany({ where: { profileId, archivedAt: { not: null } }, select: SCREENED }),
  ]);
  // A cópia do mesmo dia não pode tomar o lugar da que a pessoa acabou de arquivar.
  const put = new Map(archived.flatMap((row) => (keyOf(row) ? [[keyOf(row), row.id] as const] : [])));
  const blocked = blocker(blocklist);
  const { learned } = currentRules(profile, blocklist);
  const refusals = refusalsOf(learned);
  const teachers = new Set(learned.map((rule) => rule.from.id));
  const oldest = profile.maxAgeDays === null ? null : now.getTime() - profile.maxAgeDays * DAY;

  return <T extends Row>(rows: readonly T[]) => {
    const result: Screened<T> = { shown: [], refused: [], old: [] };
    const open = (row: Row) => row.stage === "found" || row.stage === "triaged";
    // Do mesmo anúncio repetido no dia fica o de maior nota, que é o que já foi lido.
    const best = new Map<string, Row>();
    for (const row of rows) {
      const key = open(row) ? keyOf(row) : null;
      const other = key && best.get(key);
      if (key && (!other || (row.score ?? -1) > (other.score ?? -1) || (row.score === other.score && row.id < other.id))) best.set(key, row);
    }
    for (const row of rows) {
      const teacher = teachers.has(row.id);
      if (!teacher && blocked(row)) continue;
      if (open(row) && !teacher) {
        const key = keyOf(row);
        if (key && (best.get(key) !== row || (put.get(key) ?? row.id) !== row.id)) continue;
        if (refusedBy(refusals, { ...row, pay: payOf(row) })) {
          result.refused.push(row);
          continue;
        }
        if (oldest !== null && row.score === null && row.publishedAt.getTime() < oldest) {
          result.old.push(row);
          continue;
        }
      }
      result.shown.push(row);
    }
    return result;
  };
}
