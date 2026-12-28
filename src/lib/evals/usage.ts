import type { LlmTask, RunStatus } from "../../generated/prisma/enums.ts";
import { CATALOG, findModel, PROVIDERS, type Provider } from "../ai/catalog.ts";
import type { Failure } from "../ai/errors.ts";
import type { Db } from "../db/client.ts";

/** Exemplo tem provedor próprio, e agente externo tem conta à parte. */
const REAL = { provider: { in: [...PROVIDERS] }, task: { not: "agent" as const } };

export interface UsageLine {
  provider: string;
  model: string;
  task: LlmTask;
  calls: number;
  failed: number;
  tokensIn: number;
  tokensOut: number;
  costMicroUsd: number;
  /** Média das que deram certo. */
  latencyMs: number | null;
  /** Quantas ela fez no lugar da primeira da ordem. */
  covered: number;
}

/** O gasto por modelo e função desde uma data, do mais caro para o mais barato. */
export async function loadUsage(db: Db, since: Date): Promise<UsageLine[]> {
  const where = { ...REAL, createdAt: { gte: since } };
  const by = ["provider", "model", "task"] as const;
  const [all, ok, failed, covered] = await Promise.all([
    db.triageLog.groupBy({ by: [...by], where, _count: true, _sum: { tokensIn: true, tokensOut: true, costMicroUsd: true } }),
    db.triageLog.groupBy({ by: [...by], where: { ...where, status: "ok" }, _avg: { latencyMs: true } }),
    db.triageLog.groupBy({ by: [...by], where: { ...where, status: "failed" }, _count: true }),
    db.triageLog.groupBy({ by: [...by], where: { ...where, status: "ok", fallbackFrom: { not: null } }, _count: true }),
  ]);
  type Key = { provider: string; model: string; task: LlmTask };
  const same = (a: Key) => (b: Key) => a.provider === b.provider && a.model === b.model && a.task === b.task;
  return all
    .map((line) => ({
      ...named(line),
      task: line.task,
      calls: line._count,
      failed: failed.find(same(line))?._count ?? 0,
      tokensIn: line._sum.tokensIn ?? 0,
      tokensOut: line._sum.tokensOut ?? 0,
      costMicroUsd: line._sum.costMicroUsd ?? 0,
      latencyMs: ok.find(same(line))?._avg.latencyMs ?? null,
      covered: covered.find(same(line))?._count ?? 0,
    }))
    .sort((a, b) => b.costMicroUsd - a.costMicroUsd || b.calls - a.calls);
}

export interface Call {
  id: string;
  at: string;
  provider: string;
  model: string;
  task: LlmTask;
  /** `null` se o perfil foi apagado. */
  profile: string | null;
  status: RunStatus;
  tokensIn: number;
  tokensOut: number;
  costMicroUsd: number;
  latencyMs: number | null;
  error: string | null;
  /** Esperas e novas tentativas dentro da chamada. */
  retries: number;
  /** Se ela foi a reserva: no lugar de quem e por quê. */
  covering: { model: string; reason: Failure | null } | null;
}

/** As últimas chamadas, uma por uma, e quantas existem ao todo. */
export async function loadCalls(db: Db, take: number): Promise<{ calls: Call[]; total: number }> {
  const [rows, total] = await Promise.all([
    db.triageLog.findMany({ where: REAL, orderBy: { createdAt: "desc" }, take, include: { profile: { select: { name: true } } } }),
    db.triageLog.count({ where: REAL }),
  ]);
  const calls = rows.map((row) => ({
    id: row.id, at: row.createdAt.toISOString(), ...named(row), task: row.task, profile: row.profile?.name ?? null, status: row.status,
    tokensIn: row.tokensIn, tokensOut: row.tokensOut, costMicroUsd: row.costMicroUsd, latencyMs: row.latencyMs, error: row.error, retries: row.retries,
    covering: row.fallbackFrom === null ? null : { model: modelName(row.fallbackFrom), reason: row.fallbackReason as Failure | null },
  }));
  return { calls, total };
}

/** "gemini:gemini-helium" */
function modelName(code: string): string {
  const [provider = "", ...id] = code.split(":");
  return findModel(provider as Provider, id.join(":"))?.name ?? id.join(":");
}

/** Nome de gente. Modelo que saiu do catálogo aparece pelo código. */
function named({ provider, model }: { provider: string; model: string }) {
  const known = provider as Provider;
  return { provider: CATALOG[known].name, model: findModel(known, model)?.name ?? model };
}
