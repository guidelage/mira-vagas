import { codeOf, loadChain, loadQuarantine, type Deps } from "../ai/connections.ts";
import { AiError, type Failure } from "../ai/errors.ts";
import { runJob } from "../ai/run.ts";
import type { Prisma } from "../../generated/prisma/client.ts";
import type { Db } from "../db/client.ts";
import { blocker, loadBlocklist } from "../opportunities/blocklist.ts";
import { advanceTo } from "../opportunities/board.ts";
import { inFocus } from "../opportunities/focus.ts";
import { reachOf } from "../opportunities/reach.ts";
import { loadRecord } from "../profiles/profiles.ts";
import { nextBatch, triageJobs, type Ad } from "./prompt.ts";

const WORKERS = 3;
/** Depois de tantas respostas ruins seguidas, o problema não é o anúncio. */
const MAX_IN_A_ROW = 3;

/** Falha do anúncio, e não da conta: os outros ainda podem dar certo. */
const ONLY_THESE_ADS: readonly Failure[] = ["format", "cut", "refusal", "timeout", "provider", "size", "request"];
/** O lote era grande demais ou um anúncio estragou a resposta: em dois, pelo menos metade passa. */
const SPLIT: readonly Failure[] = ["format", "cut", "refusal", "size", "request"];

export interface TriageDeps extends Deps {
  onProgress?: (done: number, total: number) => void;
  /** Só este anúncio, em qualquer etapa e mesmo fora da região. */
  only?: string;
}

export interface TriageSummary {
  scored: number;
  /** Continuam sem nota. */
  left: number;
  /** Por que parou antes do fim. */
  stopped: { failure: Failure; message: string } | null;
}

/** O que ainda não tem nota e pede decisão, do mais novo para o mais antigo. */
const unscored = (profileId: string) => ({ ...inFocus(profileId), score: null, stage: { in: ["found", "triaged"] } }) satisfies Prisma.OpportunityWhereInput;

/**
 * Dá nota ao que falta, em lotes: vários anúncios por pedido, porque é por pedido que o
 * plano gratuito conta. Cada lote é gravado na hora, então parar no meio não perde o que
 * já foi pago, e a próxima rodada retoma dali.
 * O que está fora da região do perfil espera a pessoa pedir: não vale o gasto.
 */
export async function scorePending(db: Db, profileId: string, deps: TriageDeps = {}): Promise<TriageSummary> {
  const { onProgress, only, ...ai } = deps;
  const [profile, blocklist, rows] = await Promise.all([
    loadRecord(db, profileId),
    loadBlocklist(db),
    db.opportunity.findMany({ where: only ? { ...inFocus(profileId), score: null, id: only } : unscored(profileId), orderBy: { publishedAt: "desc" } }),
  ]);
  if (!profile) return { scored: 0, left: 0, stopped: null };
  const blocked = blocker(blocklist);
  const queue = rows.filter((row) => !blocked(row) && (only || reachOf(profile, row) !== "away")).map(toAd);
  const total = queue.length;
  if (total === 0) return { scored: 0, left: 0, stopped: null };

  const jobFor = triageJobs(profile);
  /** Lotes que falharam e voltam menores, na frente da fila. */
  const again: Ad[][] = [];
  const retried = new Set<string>();
  let scored = 0;
  let done = 0;
  let inARow = 0;
  let stopped: AiError | null = null;
  onProgress?.(0, total);

  async function score(ads: Ad[]): Promise<void> {
    let logId: string | undefined;
    try {
      const batch = await runJob(db, { ...jobFor(ads), onDone: (receipt) => (logId = receipt.logId) }, ai);
      for (const [id, { score, evidence, redFlags }] of batch) {
        await db.opportunity.updateMany({ where: { id }, data: { score, redFlags, scoredById: logId, evidence: evidence as unknown as Prisma.InputJsonValue } });
        await advanceTo(db, id, "triaged");
      }
      scored += batch.size;
      inARow = 0;
      const missing = ads.filter(({ id }) => !batch.has(id));
      const fresh = missing.filter(({ id }) => !retried.has(id));
      for (const { id } of fresh) retried.add(id);
      if (fresh.length > 0) again.push(fresh);
      settle(ads.length - fresh.length);
    } catch (error) {
      if (!(error instanceof AiError)) throw error;
      if (ads.length > 1 && SPLIT.includes(error.failure)) {
        const half = Math.ceil(ads.length / 2);
        again.push(ads.slice(0, half), ads.slice(half));
        return;
      }
      if (only || !ONLY_THESE_ADS.includes(error.failure) || ++inARow >= MAX_IN_A_ROW) stopped ??= error;
      else settle(ads.length);
    }
  }
  const settle = (count: number) => onProgress?.((done += count), total);

  /** O tamanho do lote é o de quem vai atender agora: se a cota de um acaba no meio, o próximo já sai do tamanho da reserva. */
  async function take(): Promise<Ad[] | null> {
    const ready = again.shift();
    if (ready) return ready;
    if (queue.length === 0) return null;
    const [chain, away] = await Promise.all([loadChain(db, "triage"), loadQuarantine(db)]);
    const { provider } = chain.find((choice) => !away.has(codeOf(choice))) ?? chain[0] ?? { provider: "custom" as const };
    // Outro lote pode ter levado o resto da fila enquanto o banco respondia.
    return queue.length > 0 ? nextBatch(queue, provider) : null;
  }
  /** Avalia o próximo lote. Falso quando não há mais o que fazer. */
  async function step(): Promise<boolean> {
    if (stopped || ai.signal?.aborted) return false;
    const ads = await take();
    if (ads) await score(ads);
    return ads !== null;
  }
  // O primeiro lote vai sozinho: se a cota acabou, um pedido descobre, e não três.
  if (await step()) await Promise.all(Array.from({ length: WORKERS }, async () => { while (await step()); }));
  const { failure, message } = (stopped as AiError | null) ?? (ai.signal?.aborted && scored < total ? { failure: "stopped" as const, message: "Você mandou parar." } : {});
  return { scored, left: total - scored, stopped: failure && message ? { failure, message } : null };
}

type Row = Awaited<ReturnType<Db["opportunity"]["findMany"]>>[number];

const toAd = ({ id, track, title, company, location, engagement, description, payCents, payCurrency, payPeriod }: Row): Ad => ({
  id, track, title, company, location, engagement, description,
  pay: payCents !== null && payCurrency && payPeriod ? { amount: payCents / 100, currency: payCurrency, period: payPeriod } : null,
});
