/*
 * O mesmo cliente para todas as fontes: nome honesto e genérico, tempo curto,
 * poucas tentativas e respeito ao "espere" do servidor. Página que recusa o acesso
 * não é contornada: vira erro na tela Fontes.
 */

const AGENT = "job-radar/1.0 (personal use)";
const TIMEOUT = 15_000;
const TRIES = 3;
/** Espera maior que esta não cabe em uma coleta. */
const MAX_WAIT = 12_000;
const MAX_BYTES = 12_000_000;

/** A mensagem vai para a tela: frase inteira, sem endereço nem credencial. */
export class SourceError extends Error {
  override name = "SourceError";
  readonly status: number | null;
  constructor(message: string, status: number | null = null) {
    super(message);
    this.status = status;
  }
}

interface Patience {
  /** 1 = desiste na primeira recusa, para fonte que conta cada chamada. */
  tries?: number;
  /** Para fonte que faz uma conta grande antes de responder. */
  timeout?: number;
}

export interface Http {
  text(url: string, init?: RequestInit, options?: Patience): Promise<string>;
  json<T>(url: string, init?: RequestInit, options?: Patience): Promise<T>;
}

export interface HttpDeps {
  fetch?: typeof fetch;
  signal?: AbortSignal;
  /** Trocada nos testes, para não esperar de verdade. */
  sleep?: (ms: number) => Promise<void>;
}

export const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function createHttp({ fetch: request = fetch, signal, sleep = pause }: HttpDeps = {}): Http {
  async function once(url: string, init: RequestInit, limit: number): Promise<Response | SourceError> {
    const timeout = AbortSignal.timeout(limit);
    try {
      return await request(url, {
        ...init,
        headers: { "user-agent": AGENT, "accept-language": "pt-BR,pt;q=0.9,en;q=0.8", ...init.headers },
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
    } catch {
      return new SourceError(timeout.aborted || signal?.aborted ? "A fonte demorou demais para responder." : "A fonte não respondeu. Confira a internet.");
    }
  }

  async function text(url: string, init: RequestInit = {}, { tries = TRIES, timeout = TIMEOUT }: Patience = {}): Promise<string> {
    for (let attempt = 1; ; attempt++) {
      const response = await once(url, init, timeout);
      if (response instanceof Response && response.ok) {
        const body = await response.text().catch(() => null);
        if (body === null) throw new SourceError("A resposta da fonte chegou pela metade.");
        if (body.length > MAX_BYTES) throw new SourceError("A resposta da fonte veio grande demais.");
        return body;
      }
      const failure = response instanceof Response ? fromStatus(response.status) : response;
      const wait = response instanceof Response ? waitFor(response, attempt) : attempt * 700;
      const retry = failure.status === null || failure.status === 429 || (failure.status >= 500 && failure.status < 600);
      if (!retry || attempt >= tries || wait > MAX_WAIT || signal?.aborted) throw failure;
      await sleep(wait + Math.random() * 300);
    }
  }

  return {
    text,
    async json<T>(url: string, init: RequestInit = {}, options?: Patience) {
      const body = await text(url, { ...init, headers: { accept: "application/json", ...init.headers } }, options);
      try {
        return JSON.parse(body) as T;
      } catch {
        throw new SourceError("A fonte respondeu fora do formato esperado.");
      }
    },
  };
}

function fromStatus(status: number): SourceError {
  if (status === 429) return new SourceError("A fonte pediu para esperar (HTTP 429).", status);
  // 999 é como o LinkedIn recusa.
  if (status === 401 || status === 403 || status === 999) return new SourceError(`A fonte recusou o acesso (HTTP ${status}).`, status);
  if (status >= 500) return new SourceError(`A fonte está fora do ar (HTTP ${status}).`, status);
  return new SourceError(`A fonte não aceitou o pedido (HTTP ${status}).`, status);
}

/** `Retry-After` em segundos ou em data. */
function waitFor(response: Response, attempt: number): number {
  const header = response.headers.get("retry-after");
  if (!header) return 900 * 2 ** (attempt - 1);
  const seconds = Number(header);
  return Number.isFinite(seconds) ? seconds * 1_000 : Math.max(0, Date.parse(header) - Date.now()) || MAX_WAIT + 1;
}

/**
 * Faz as buscas, poucas de cada vez. Se uma falha, as outras valem e a tela diz
 * quantas faltaram; se todas falham, a fonte falhou.
 */
export async function each<T>(items: readonly T[], work: (item: T) => Promise<void>, warn: (message: string) => void, workers = 3): Promise<void> {
  const failures: unknown[] = [];
  const queue = [...items];
  await Promise.all(
    Array.from({ length: Math.min(workers, queue.length) }, async () => {
      for (let item = queue.shift(); item !== undefined; item = queue.shift()) {
        try {
          await work(item);
        } catch (error) {
          failures.push(error);
        }
      }
    }),
  );
  const [first] = failures;
  if (!first) return;
  if (failures.length === items.length || !(first instanceof SourceError)) throw first;
  warn(`${failures.length} de ${items.length} buscas ficaram sem resposta. ${first.message}`);
}
