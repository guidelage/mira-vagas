import type { Provider } from "./catalog.ts";
import type { Failure } from "./errors.ts";

/*
 * Quem está sem condição de atender agora, e até quando. Quatro anúncios são
 * avaliados ao mesmo tempo: se um descobre que o limite acabou, os outros três
 * não precisam bater na mesma porta. Mora no processo, como o teto (run.ts).
 */

interface Rest {
  until: number;
  failure: Failure;
}

const shared = globalThis as { miraPace?: Map<string, Rest> };
const pace = (shared.miraPace ??= new Map());

const MINUTE = 60_000;
/** Quanto tempo a falha costuma durar quando o provedor não diz. */
const REST: Partial<Record<Failure, number>> = {
  rate: MINUTE,
  credit: 60 * MINUTE,
  key: 60 * MINUTE,
  permission: 60 * MINUTE,
  model: 60 * MINUTE,
  provider: MINUTE,
  timeout: MINUTE,
  offline: MINUTE / 2,
};
/** Chave, crédito e rede são do provedor inteiro; o resto é de cada modelo. */
const WHOLE_PROVIDER: readonly Failure[] = ["key", "credit", "offline"];

/** Quem diz a verdade sobre quando a cota do dia volta. O Google pede segundos mesmo sem cota até amanhã. */
const HONEST: readonly Provider[] = ["groq", "openai", "openrouter"];
const DAY = 24 * 60 * MINUTE;
/** Cota do dia que volta antes disto não vale mais uma tentativa por minuto. */
const SHORTEST = 5 * MINUTE;

/** Quando a cota do dia volta: a virada do dia no relógio do provedor. O Google conta em Los Angeles; os outros, em UTC. */
export function quotaReturns(provider: Provider, retryAfter?: number, now = Date.now()): number {
  if (retryAfter && HONEST.includes(provider)) return now + Math.min(Math.max(retryAfter, SHORTEST), DAY);
  const clock = new Intl.DateTimeFormat("en-US", { timeZone: provider === "gemini" ? "America/Los_Angeles" : "UTC", hourCycle: "h23", hour: "numeric", minute: "numeric", second: "numeric" }).formatToParts(now);
  const [hour = 0, minute = 0, second = 0] = clock.filter(({ type }) => type !== "literal").map(({ value }) => Number(value));
  return now + DAY - ((hour * 60 + minute) * 60 + second) * 1_000;
}

export function rest(provider: Provider, model: string, failure: Failure, ms = REST[failure]): void {
  if (ms) pace.set(WHOLE_PROVIDER.includes(failure) ? provider : `${provider}:${model}`, { until: Date.now() + ms, failure });
}

/** `null` se ele pode atender agora. */
export function resting(provider: Provider, model: string): { ms: number; failure: Failure } | null {
  const rests = [pace.get(provider), pace.get(`${provider}:${model}`)].filter((item) => item !== undefined);
  const last = rests.sort((a, b) => b.until - a.until)[0];
  const ms = last ? last.until - Date.now() : 0;
  return last && ms > 0 ? { ms, failure: last.failure } : null;
}

/** Respondeu, ou a pessoa trocou a chave: vale tentar de novo já. */
export function warmUp(provider?: Provider, model?: string): void {
  if (!provider) return pace.clear();
  for (const key of [...pace.keys()]) {
    if (key === provider || (model ? key === `${provider}:${model}` : key.startsWith(`${provider}:`))) pace.delete(key);
  }
}
