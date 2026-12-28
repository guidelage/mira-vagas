import { setTimeout as sleep } from "node:timers/promises";
import type { Db } from "../db/client.ts";
import { cost, duration, money } from "../format.ts";
import { theProvider, type Provider, type Task } from "./catalog.ts";
import { codeOf, loadCapCents, loadChain, loadQuarantine, noteUse, quarantine, readKey, spentToday, type Choice, type Deps } from "./connections.ts";
import { AiError, type Failure, type Usage } from "./errors.ts";
import { rest, resting, warmUp } from "./pace.ts";
import { ask, type Question } from "./providers.ts";

export interface Job<T> extends Question {
  /** De qual ordem de modelos em Conexões ela usa. */
  task: Task;
  /** Como a chamada aparece em Evals e custos, quando não é o nome da ordem. */
  as?: "focus";
  /** A pessoa está parada na tela, esperando: mesmo sem reserva, desiste logo e diz por quê. */
  hurry?: boolean;
  profileId: string;
  /** O anúncio que a chamada avalia, quando é triagem. */
  opportunityId?: string;
  /** Quantos anúncios vão na mesma chamada. */
  items?: number;
  promptVersion: string;
  /** Menos que isto não dá para terminar a resposta: melhor nem começar a gastar. */
  minTokens: number;
  /** Confere o JSON. Lançar aqui conta como resposta em formato errado, ou com o motivo de um AiError. */
  parse: (json: unknown) => T;
  /** A nota que fica no registro, para os Evals. */
  score?: (value: T) => number | undefined;
  /** Quem fez e quanto custou, para quem mostra isso junto do resultado. */
  onDone?: (receipt: Receipt) => void;
}

export interface Receipt extends Usage {
  /** A linha do registro. */
  logId: string;
  provider: Provider;
  model: string;
  latencyMs: number;
}

/** Como o aviso de teto chama cada trabalho. */
const CAP_WORDS: Record<Task | "focus", [what: string, each: string]> = { focus: ["este ajuste", "ele"], triage: ["mais notas", "cada uma"], extraction: ["esta leitura", "ela"], material: ["este texto", "ele"] };

/** Para menos, para o teto errar para o lado seguro. Em português um token tem perto de 3,5 letras. */
const CHARS_PER_TOKEN = 2.5;

/** O problema é de quem atende, e não do texto: outra IA pode dar conta. */
const TRY_ANOTHER: readonly Failure[] = ["rate", "quota", "size", "credit", "key", "permission", "model", "timeout", "offline", "provider", "request"];
/** Costuma passar sozinho. */
const PASSES: readonly Failure[] = ["rate", "timeout", "offline", "provider"];
const BACKOFF = [2_000, 6_000, 15_000, 30_000];
/** Com reserva, a espera é curta. Sem reserva, cabe a virada do minuto do provedor. */
const PATIENCE = { reserve: { tries: 2, wait: 8_000 }, alone: { tries: 5, wait: 65_000 } };
/** Resposta que não chega já custou minutos: uma segunda chance basta. */
const SLOW_TRIES = 2;
/** Espera menor que esta não vale um aviso na tela. */
const WORTH_SAYING = 4_000;

/**
 * A única porta para um LLM. Confere o teto do dia, chama o modelo escolhido em
 * Conexões e registra tokens, custo e tempo, dê certo ou não. Se ele não atende,
 * espera um pouco, tenta de novo e passa para o próximo da ordem. Quem está sem
 * cota até amanhã nem é chamado, e por isso não enche o registro de falhas.
 */
export async function runJob<T>(db: Db, job: Job<T>, deps: Deps = {}): Promise<T> {
  const [chain, away] = await Promise.all([loadChain(db, job.task), loadQuarantine(db)]);
  const [primary] = chain;
  if (!primary) throw new AiError("no_provider", "Nenhuma IA ligada.");
  const present = chain.filter((choice) => !away.has(codeOf(choice)));
  if (present.length === 0) throw outOfQuota(chain, away);

  let first: AiError | null = null;
  const order = readyFirst(present);
  for (const [i, choice] of order.entries()) {
    const reason = first?.failure ?? (away.has(codeOf(primary)) ? "quota" : resting(primary.provider, primary.model.id)?.failure);
    try {
      return await attempt(db, job, choice, deps, {
        alone: i === order.length - 1,
        ...(choice !== primary && { from: codeOf(primary), reason, notice: handover(primary, choice) }),
      });
    } catch (error) {
      if (!(error instanceof AiError) || !TRY_ANOTHER.includes(error.failure)) throw error;
      first ??= error;
    }
  }
  if (order.length > 1 && first) throw new AiError(first.failure, `${first.message} As reservas também não atenderam.`, first.usage);
  throw first;
}

function outOfQuota(chain: readonly Choice[], away: ReadonlyMap<string, number>): AiError {
  const [next] = chain.toSorted((a, b) => (away.get(codeOf(a)) ?? 0) - (away.get(codeOf(b)) ?? 0));
  const back = duration(Math.max((away.get(next ? codeOf(next) : "") ?? 0) - Date.now(), 0));
  return new AiError("quota", chain.length === 1 ? `A cota de hoje do ${next?.model.name} acabou. Ela volta em ${back}.` : `A cota de hoje de todos os modelos desta tarefa acabou. O primeiro a voltar é o ${next?.model.name}, em ${back}.`);
}

/** Dentro da mesma conta, o que muda é o modelo. */
const handover = (from: Choice, to: Choice) =>
  from.provider === to.provider
    ? `O ${from.model.name} não atendeu. O ${to.model.name} assumiu, na mesma chave.`
    : `${theProvider(from.provider)} não atendeu. ${theProvider(to.provider)} assumiu.`;

/** Quem está de castigo só entra se os outros falharem, começando por quem volta antes. */
function readyFirst(chain: readonly Choice[]): Choice[] {
  const wait = new Map(chain.map((choice) => [choice, resting(choice.provider, choice.model.id)?.ms ?? 0]));
  return [...chain].sort((a, b) => (wait.get(a) ?? 0) - (wait.get(b) ?? 0));
}

interface Turn {
  /** Não há mais ninguém na ordem: vale esperar mais. */
  alone: boolean;
  /** Só na reserva: no lugar de quem, por quê e o que dizer na tela. */
  from?: string;
  reason?: Failure;
  notice?: string;
}

/** Uma IA, uma linha no registro, com as esperas dentro dela. */
async function attempt<T>(db: Db, job: Job<T>, choice: Choice, deps: Deps, { alone, from, reason, notice }: Turn): Promise<T> {
  const { provider, model } = choice;
  const { tries, wait: patience } = alone && !job.hurry ? PATIENCE.alone : PATIENCE.reserve;
  const { id } = await db.triageLog.create({
    data: {
      task: job.as ?? job.task, profileId: job.profileId, opportunityId: job.opportunityId, provider, model: model.id, promptVersion: job.promptVersion,
      items: job.items ?? 1, status: "running", fallbackFrom: from, fallbackReason: reason,
    },
    select: { id: true },
  });
  const pause = async (ms: number, why: string) => {
    if (ms >= WORTH_SAYING) deps.onNotice?.(`${why} Continuo em ${Math.ceil(ms / 1_000)} s.`);
    await (deps.sleep ? deps.sleep(ms) : sleep(ms, undefined, { signal: deps.signal }).catch(() => {}));
    if (deps.signal?.aborted) throw new AiError("stopped", "Você mandou parar.");
  };

  let started = performance.now();
  let retries = 0;
  // Só devolve o reservado depois de o custo real estar no banco: o dinheiro nunca some das duas contas.
  let release = () => {};
  const onReserve = (give: () => void) => {
    started = performance.now();
    release = give;
  };
  try {
    const held = resting(provider, model.id);
    // Outro anúncio já descobriu o limite: espera junto, em vez de levar o mesmo não.
    if (held && held.ms <= patience) await pause(held.ms, `${theProvider(provider)} pediu para esperar.`);
    for (;;) {
      try {
        const { value, usage } = await call(db, job, choice, deps, onReserve);
        const latencyMs = since(started);
        await db.triageLog.update({ where: { id }, data: { ...usage, status: "ok", retries, latencyMs, score: job.score?.(value) } });
        job.onDone?.({ ...usage, logId: id, provider, model: model.id, latencyMs });
        warmUp(provider, model.id);
        await noteUse(db, provider, null);
        deps.onNotice?.(notice ?? null);
        return value;
      } catch (error) {
        if (!(error instanceof AiError)) throw error;
        const wait = jitter(error.retryAfter ?? BACKOFF[Math.min(retries, BACKOFF.length - 1)] ?? 0);
        const again = PASSES.includes(error.failure) && retries + 1 < (error.failure === "timeout" ? SLOW_TRIES : tries) && wait <= patience;
        rest(provider, model.id, error.failure, error.retryAfter ?? (again ? wait : undefined));
        if (error.failure === "quota") await quarantine(db, choice, error.retryAfter);
        if (!again) throw error;
        retries++;
        release();
        release = () => {};
        await pause(wait, error.message);
      }
    }
  } catch (error) {
    const known = error instanceof AiError ? error : null;
    await db.triageLog.update({
      where: { id },
      data: { ...known?.usage, status: "failed", retries, latencyMs: since(started), error: known?.message ?? "Falha interna do MiraVagas." },
    });
    if (known) await noteUse(db, provider, known);
    throw error;
  } finally {
    release();
  }
}

/** Uma ida ao provedor. Quem chamou devolve o dinheiro reservado. */
async function call<T>(db: Db, job: Job<T>, choice: Choice, deps: Deps, onReserve: (release: () => void) => void): Promise<{ value: T; usage: Usage }> {
  const { maxTokens, release } = await reserve(db, job, choice);
  onReserve(release);
  const key = await readKey(db, choice.provider, deps);
  if (key instanceof AiError) throw key;
  const asked = ask(choice.provider, choice.model, { ...job, maxTokens }, { key, url: choice.url, fetch: deps.fetch ?? fetch });
  // A tabela de preços não sabe que esta chave é do plano gratuito. Resposta que não serviu também conta zero.
  const { json, ...usage } = choice.free ? await asked.then((answer) => ({ ...answer, costMicroUsd: 0 }), withoutCost) : await asked;
  try {
    return { value: job.parse(json), usage };
  } catch (error) {
    if (error instanceof AiError) throw new AiError(error.failure, error.message, usage);
    throw new AiError("format", "A resposta do modelo veio fora do formato.", usage);
  }
}

function withoutCost(error: unknown): never {
  if (!(error instanceof AiError) || !error.usage) throw error;
  throw new AiError(error.failure, error.message, { ...error.usage, costMicroUsd: 0 }, error.retryAfter);
}

/** Um pouco a mais, e diferente para cada um: quatro pedidos não voltam no mesmo instante. */
const jitter = (ms: number) => Math.round(ms * (1.05 + Math.random() * 0.2));
const since = (started: number) => Math.round(performance.now() - started);

/**
 * O que as chamadas em curso ainda podem gastar. O custo delas só chega ao banco
 * no fim, e sem isto quatro chamadas juntas passariam do teto. O Next carrega o
 * módulo mais de uma vez, então a conta mora no processo.
 */
interface Budget {
  held: number;
  waiting: (() => void)[];
  turn: Promise<unknown>;
}
const shared = globalThis as { miraBudget?: Budget };
const budget = (shared.miraBudget ??= { held: 0, waiting: [], turn: Promise.resolve() });

/**
 * Separa do teto o máximo que esta chamada pode custar. O provedor corta a resposta
 * ali. Se só não cabe por causa das chamadas em curso, espera uma delas acabar.
 */
function reserve(db: Db, job: Pick<Job<unknown>, "task" | "as" | "system" | "user" | "schema" | "minTokens" | "maxTokens">, { model, free }: Choice): Promise<{ maxTokens: number; release: () => void }> {
  const isFree = free || model.input + model.output === 0;
  const question = (job.system.length + job.user.length + JSON.stringify(job.schema).length) / CHARS_PER_TOKEN;
  const reservation = budget.turn.then(async () => {
    for (;;) {
      const { held } = budget;
      const [capCents, spent] = await Promise.all([loadCapCents(db), spentToday(db)]);
      // O teto é de dinheiro. O que não gasta nenhum só para quando a pessoa pausa tudo, com teto zero.
      if (isFree && capCents > 0) return { maxTokens: job.maxTokens, release: () => {} };
      const left = capCents * 10_000 - spent - held;
      const fits = Math.floor((left - question * model.input) / model.output);
      if (fits >= job.minTokens) {
        const maxTokens = Math.min(fits, job.maxTokens);
        return { maxTokens, release: hold(question * model.input + maxTokens * model.output) };
      }
      if (held === 0) {
        const [what, each] = CAP_WORDS[job.as ?? job.task];
        const needed = Math.ceil(question * model.input + job.minTokens * model.output);
        throw new AiError(
          "cap",
          `O teto de hoje não cobre ${what}: sobram ${cost(Math.max(left, 0) / 1_000_000)} de ${money({ amount: capCents / 100, currency: "USD" })} e ${each} pede cerca de ${cost(needed / 1_000_000)}.`,
        );
      }
      if (budget.held === held) await new Promise<void>((resolve) => budget.waiting.push(resolve));
    }
  });
  budget.turn = reservation.catch(() => {});
  return reservation;
}

/** Em milionésimos inteiros: com frações, a soma e a subtração deixariam um resto que nunca é liberado. */
function hold(cost: number): () => void {
  const amount = Math.ceil(cost);
  budget.held += amount;
  return () => {
    budget.held -= amount;
    for (const wake of budget.waiting.splice(0)) wake();
  };
}
