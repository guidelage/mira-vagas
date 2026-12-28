import { costMicroUsd, fallbackPrice, findModel, PROVIDERS } from "../ai/catalog.ts";
import type { Db } from "../db/client.ts";

export interface AgentCost {
  agent: string;
  model: string;
  provider?: string;
  tokensIn: number;
  tokensOut: number;
  /** Em dólares, se o agente souber. Sem ele, vale o preço do catálogo. */
  costUsd?: number;
  note?: string;
}

/** O que um agente de fora gastou por conta própria. Fica fora do teto do dia, que é só da IA do MiraVagas. */
export async function logAgentCost(db: Db, { agent, model, provider, tokensIn, tokensOut, costUsd, note }: AgentCost): Promise<{ costUsd: number; from: "agent" | "catalog" | "unknown" }> {
  const price = PROVIDERS.map((one) => findModel(one, model)).find(Boolean) ?? fallbackPrice(model);
  const micro = costUsd !== undefined ? Math.round(costUsd * 1_000_000) : price ? costMicroUsd(price, tokensIn, tokensOut) : 0;
  await db.triageLog.create({
    data: { task: "agent", agent, note: note ?? null, provider: provider ?? "externo", model, promptVersion: "externo", status: "ok", tokensIn, tokensOut, costMicroUsd: micro },
  });
  return { costUsd: micro / 1_000_000, from: costUsd !== undefined ? "agent" : price ? "catalog" : "unknown" };
}

export interface AgentLine {
  agent: string;
  model: string;
  reports: number;
  tokensIn: number;
  tokensOut: number;
  costMicroUsd: number;
}

/** Por agente e modelo, do mais caro para o mais barato. Chave removida continua na conta. */
export async function loadAgentUsage(db: Db, since: Date): Promise<AgentLine[]> {
  const rows = await db.triageLog.groupBy({
    by: ["agent", "model"],
    where: { task: "agent", createdAt: { gte: since } },
    _count: true,
    _sum: { tokensIn: true, tokensOut: true, costMicroUsd: true },
  });
  return rows
    .map(({ agent, model, _count, _sum }) => ({
      agent: agent ?? "Sem nome", model, reports: _count, tokensIn: _sum.tokensIn ?? 0, tokensOut: _sum.tokensOut ?? 0, costMicroUsd: _sum.costMicroUsd ?? 0,
    }))
    .sort((a, b) => b.costMicroUsd - a.costMicroUsd || b.reports - a.reports);
}
