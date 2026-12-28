import type { LlmTask } from "../../generated/prisma/enums.ts";
import type { Prisma } from "../../generated/prisma/client.ts";
import type { Db } from "../db/client.ts";
import { TASK_NAMES } from "./tasks.ts";
import { modelName, REAL, toCall, type Call } from "./usage.ts";

/*
 * O registro de chamadas: filtrar, mostrar aos poucos e limpar. O dia começa à meia-noite deste
 * computador, a mesma conta do teto (spentToday, em ai/connections.ts).
 */

export const PERIODS = ["hoje", "7", "30", "tudo"] as const;
export type Period = (typeof PERIODS)[number];
export const OUTCOMES = ["todas", "falhas", "reserva"] as const;
export type Outcome = (typeof OUTCOMES)[number];

/** Quantas aparecem de cada vez. */
export const PAGE = 20;
const MOST = 2_000;
const DAY = 86_400_000;

export interface HistoryFilter {
  period: Period;
  outcome: Outcome;
  /** Pedaço do nome do modelo, do provedor ou da função. */
  search: string;
  take: number;
}

/** O que vem no endereço da página. Valor estranho vira o padrão. */
export function parseFilter(query: Readonly<Record<string, string | string[] | undefined>>): HistoryFilter {
  const one = (name: string) => (typeof query[name] === "string" ? query[name] : "");
  const take = Number(one("ver"));
  return {
    period: PERIODS.find((period) => period === one("periodo")) ?? "tudo",
    outcome: OUTCOMES.find((outcome) => outcome === one("status")) ?? "todas",
    search: one("q").trim().slice(0, 80),
    take: Number.isInteger(take) && take > PAGE ? Math.min(take, MOST) : PAGE,
  };
}

export interface History {
  calls: Call[];
  /** Quantas chamadas o filtro encontra. */
  matched: number;
  /** Quantas existem sem filtro nenhum. */
  total: number;
}

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export async function loadHistory(db: Db, { period, outcome, search, take }: HistoryFilter = parseFilter({}), now = new Date()): Promise<History> {
  const since = period === "tudo" ? null : period === "hoje" ? startOfDay(now) : new Date(now.getTime() - Number(period) * DAY);
  const where: Prisma.TriageLogWhereInput = {
    ...REAL,
    ...(since && { createdAt: { gte: since } }),
    ...(outcome === "falhas" && { status: "failed" }),
    ...(outcome === "reserva" && { status: "ok", fallbackFrom: { not: null } }),
    ...(search && { AND: [await matching(db, search)] }),
  };
  const [rows, matched, total] = await Promise.all([
    db.triageLog.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take, include: { profile: { select: { name: true } } } }),
    db.triageLog.count({ where }),
    db.triageLog.count({ where: REAL }),
  ]);
  return { calls: rows.map(toCall), matched, total };
}

/** A comparação é aqui, e não no banco: ignora acento e conhece o nome de catálogo, igual no SQLite e no Postgres. */
async function matching(db: Db, search: string): Promise<Prisma.TriageLogWhereInput> {
  const wanted = plain(search);
  const has = (...texts: string[]) => texts.some((text) => plain(text).includes(wanted));
  const models = await db.triageLog.groupBy({ by: ["provider", "model"], where: REAL });
  return {
    OR: [
      { task: { in: (Object.keys(TASK_NAMES) as LlmTask[]).filter((task) => has(TASK_NAMES[task])) } },
      ...models.filter(({ provider, model }) => has(model, provider, modelName(`${provider}:${model}`))).map(({ provider, model }) => ({ provider, model })),
    ],
  };
}

/* ---------- Limpeza ---------- */

/** Nenhuma opção alcança hoje: é o gasto de hoje que segura o teto. */
export const CLEANUPS = ["hoje", "7", "30"] as const;
export type Cleanup = (typeof CLEANUPS)[number];

export interface CleanupView {
  calls: number;
  costMicroUsd: number;
}

function removable(cleanup: Cleanup, now: Date): Prisma.TriageLogWhereInput {
  const today = startOfDay(now).getTime();
  const limit = cleanup === "hoje" ? today : Math.min(today, now.getTime() - Number(cleanup) * DAY);
  return {
    ...REAL,
    createdAt: { lt: new Date(limit) },
    // Chamada que começou antes da meia-noite e ainda não acabou: ela vai gravar o custo nesta linha.
    NOT: { status: "running", createdAt: { gte: new Date(now.getTime() - DAY / 24) } },
  };
}

/** Quantos registros cada opção tira, antes de a pessoa escolher. */
export async function countCleanups(db: Db, now = new Date()): Promise<Record<Cleanup, CleanupView>> {
  const entries = await Promise.all(
    CLEANUPS.map(async (cleanup) => {
      const { _count, _sum } = await db.triageLog.aggregate({ where: removable(cleanup, now), _count: true, _sum: { costMicroUsd: true } });
      return [cleanup, { calls: _count, costMicroUsd: _sum.costMicroUsd ?? 0 }] as const;
    }),
  );
  return Object.fromEntries(entries) as Record<Cleanup, CleanupView>;
}

/** Apaga de vez e diz quantos saíram. As notas, os votos e o que os agentes de fora informaram ficam. */
export async function cleanHistory(db: Db, cleanup: unknown, now = new Date()): Promise<number> {
  const known = CLEANUPS.find((one) => one === cleanup);
  if (!known) throw new TypeError("Limpeza desconhecida.");
  return (await db.triageLog.deleteMany({ where: removable(known, now) })).count;
}
