import { timingSafeEqual } from "node:crypto";
import { collect, NothingToSearch, type CollectDeps } from "./collectors/collect.ts";
import type { Db } from "./db/client.ts";

/*
 * O que roda com hora marcada, sem ninguém na frente. Quem chama é o agendador da Vercel
 * (vercel.json) ou qualquer outro, sempre com o segredo. Tarefa nova é um item em TASKS e,
 * para rodar sozinha, uma linha em vercel.json.
 */

export const MIN_CRON_SECRET = 16;
/** A função pode durar 300 s. Nada novo começa depois disto, para a resposta sair. */
const LAST_START = 140_000;

export type Gate = "open" | "denied" | "unset";

/** Sem segredo definido ninguém entra: a rota fica na internet e gasta tempo de máquina. */
export function checkCron(authorization: string | null, secret = process.env.CRON_SECRET?.trim()): Gate {
  if (!secret || secret.length < MIN_CRON_SECRET) return "unset";
  const [given, wanted] = [Buffer.from(authorization ?? ""), Buffer.from(`Bearer ${secret}`)];
  return given.length === wanted.length && timingSafeEqual(given, wanted) ? "open" : "denied";
}

type CronTask = (db: Db) => Promise<object>;

/** Consulta as fontes de cada perfil, começando por quem espera há mais tempo. Não chama IA: dar nota gasta, e continua sendo escolha da pessoa. */
export const collectAll = async (db: Db, deps: CollectDeps = {}) => {
  const now = deps.now ?? (() => new Date());
  const started = now().getTime();
  const profiles = await db.profile.findMany({
    where: { sample: false },
    select: { id: true, collectorRuns: { orderBy: { startedAt: "desc" }, take: 1, select: { startedAt: true } } },
  });
  const last = (profile: (typeof profiles)[number]) => profile.collectorRuns[0]?.startedAt.getTime() ?? 0;
  const total = { profiles: 0, waiting: 0, sources: 0, failed: 0, inserted: 0 };
  for (const { id } of profiles.sort((a, b) => last(a) - last(b))) {
    if (now().getTime() - started > LAST_START) {
      total.waiting++;
      continue;
    }
    try {
      const { sources, failed, inserted } = await collect(db, id, deps);
      total.profiles++;
      total.sources += sources;
      total.failed += failed;
      total.inserted += inserted;
    } catch (error) {
      if (!(error instanceof NothingToSearch)) throw error;
    }
  }
  return total;
};

export const TASKS: Readonly<Record<string, CronTask>> = { coletar: (db) => collectAll(db) };
