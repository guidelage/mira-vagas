import type { Deps } from "./ai/connections.ts";
import { collect, NothingToSearch, type CollectDeps, type CollectSummary } from "./collectors/collect.ts";
import type { Db } from "./db/client.ts";
import { scorePending, type TriageDeps, type TriageSummary } from "./triage/triage.ts";

/*
 * Coletar e dar nota, em segundo plano. A tela pede e segue a vida; o andamento
 * fica na memória deste processo, e o que foi feito, no banco.
 */

export interface Activity {
  phase: "collecting" | "scoring";
  /** Fontes que terminaram, ou anúncios com nota. */
  done: number;
  total: number;
  /** Quantas novidades a coleta desta rodada trouxe. `null` se a pessoa só pediu notas. */
  collected: number | null;
  /** O que está segurando o trabalho, ou quem assumiu, em uma frase. */
  notice: string | null;
  /** O anúncio da vez, quando a nota é de um só. */
  only: string | null;
  /** A pessoa mandou parar: falta terminar o que já saiu. */
  stopping: boolean;
}

export interface Outcome {
  at: string;
  /** `null` quando a pessoa só pediu as notas. */
  collected: CollectSummary | null;
  scoring: TriageSummary | null;
  /** Não deu nem para começar. */
  problem: string | null;
  only: string | null;
}

export interface Radar {
  activity: Activity | null;
  outcome: Outcome | null;
}

/** O Next carrega o módulo em mais de um pacote; o andamento precisa ser um só. */
const shared = globalThis as { miraRadar?: Map<string, Radar>; miraStops?: Map<string, AbortController> };
const radars = (shared.miraRadar ??= new Map());
const stops = (shared.miraStops ??= new Map());

export const loadRadar = (profileId: string): Radar => radars.get(profileId) ?? { activity: null, outcome: null };

type Work = "collect" | "score";
type RadarDeps = Pick<CollectDeps, "collect" | "now"> & Omit<Deps, "signal" | "onNotice"> & Pick<TriageDeps, "only">;

/**
 * Marca o perfil como ocupado e devolve o trabalho para rodar depois da resposta.
 * `null` se ele já está rodando: dois cliques não viram duas coletas.
 */
export function begin(db: Db, profileId: string, work: Work, { collect: read, now, only, ...ai }: RadarDeps = {}): (() => Promise<void>) | null {
  if (loadRadar(profileId).activity) return null;
  const stop = new AbortController();
  stops.set(profileId, stop);
  let activity: Activity = { phase: work === "collect" ? "collecting" : "scoring", done: 0, total: 0, collected: null, notice: null, only: only ?? null, stopping: false };
  const set = (change: Partial<Activity>) => {
    activity = { ...activity, ...change, stopping: stop.signal.aborted };
    radars.set(profileId, { activity, outcome: null });
  };
  const onProgress = (done: number, total: number) => set({ done, total });
  set({});

  return async () => {
    const outcome: Outcome = { at: "", collected: null, scoring: null, problem: null, only: only ?? null };
    try {
      if (work === "collect") {
        outcome.collected = await collect(db, profileId, { collect: read, now, cipherKey: ai.cipherKey, onProgress });
        set({ phase: "scoring", done: 0, total: 0, collected: outcome.collected.inserted });
      }
      outcome.scoring = await scorePending(db, profileId, { ...ai, only, signal: stop.signal, onProgress, onNotice: (notice) => set({ notice }) });
    } catch (error) {
      if (!(error instanceof NothingToSearch)) console.error("[radar]", error);
      outcome.problem = error instanceof NothingToSearch ? error.message : "O MiraVagas parou por uma falha interna. O que já tinha chegado foi guardado.";
    }
    stops.delete(profileId);
    radars.set(profileId, { activity: null, outcome: { ...outcome, at: new Date().toISOString() } });
  };
}

/** Deixa terminar o que já saiu, que já foi pago, e não começa mais nada. */
export function stop(profileId: string): void {
  stops.get(profileId)?.abort();
  const { activity } = loadRadar(profileId);
  if (activity) radars.set(profileId, { activity: { ...activity, stopping: true, notice: null }, outcome: null });
}
