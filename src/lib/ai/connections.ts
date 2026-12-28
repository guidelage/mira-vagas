import type { Db } from "../db/client.ts";
import { InvalidInput, parseMoney } from "../profiles/input.ts";
import { loadKey } from "../secrets/key.ts";
import { UnreadableSecretError } from "../secrets/cipher.ts";
import { deleteSettings, getSetting, readSecret, saveSecret, setSetting } from "../settings.ts";
import { CATALOG, detectProvider, ofProvider, PROVIDERS, TASKS, type Model, type Provider, type Task } from "./catalog.ts";
import { AiError } from "./errors.ts";
import { quotaReturns, warmUp } from "./pace.ts";
import { checkKey, listModels, type Fetch } from "./providers.ts";

/** Como estava a chave na última vez que alguém a usou. */
export const HEALTH = ["ok", "unconfirmed", "refused", "no_credit", "unreadable"] as const;
export type Health = (typeof HEALTH)[number];

export interface Connection {
  /** Só o fim da chave. O resto nunca sai do servidor. */
  last4: string;
  health: Health;
  checkedAt: string;
  /** Só no endereço próprio. */
  endpoint?: Endpoint;
  /** Chave em plano gratuito: os tokens contam, o dinheiro não. */
  free?: true;
}

/** Servidor que fala o formato da OpenAI: um gateway, outro provedor ou um modelo neste computador. */
export interface Endpoint {
  /** Sem barra no fim: "http://localhost:11434/v1". */
  url: string;
  model: Model;
}

export interface Choice {
  provider: Provider;
  model: Model;
  /** Só no endereço próprio. */
  url?: string;
  /** A chamada custa zero de verdade, e o teto do dia não a segura. */
  free?: true;
}

export interface Connections {
  keys: Record<Provider, Connection | null>;
  /** Quem faz cada trabalho, e quem assume se o de cima falhar. Vazia sem nenhuma chave. */
  chains: Record<Task, Choice[]>;
  capCents: number;
  spentTodayMicroUsd: number;
  /** Modelos em quarentena porque a cota do dia acabou: código e quando voltam. */
  quarantine: Record<string, string>;
}

/** Rede e chave de cifra só são trocadas nos testes. */
export interface Deps {
  fetch?: Fetch;
  cipherKey?: Buffer;
  sleep?: (ms: number) => Promise<void>;
  /** A pessoa mandou parar. */
  signal?: AbortSignal;
  /** O que está segurando ou mudando o trabalho, em uma frase. `null` quando volta ao normal. */
  onNotice?: (notice: string | null) => void;
}

const DEFAULT_CAP_CENTS = 100;
const MAX_CAP_CENTS = 100_000;
const MAX_CHAIN = 6;
const CAP = "ai.dailyCapCents";
const secretOf = (provider: Provider) => `ai.${provider}.key`;
const stateOf = (provider: Provider) => `ai.${provider}`;
/** A escolha de antes da ordem de reserva. Ainda vale como a primeira. */
const modelOf = (task: Task) => `ai.model.${task}`;
const chainOf = (task: Task) => `ai.chain.${task}`;

export async function loadConnections(db: Db): Promise<Connections> {
  const [keys, capCents, spentTodayMicroUsd, until] = await Promise.all([loadKeys(db), loadCapCents(db), spentToday(db), loadQuarantine(db)]);
  const chains = await Promise.all(TASKS.map(async (task) => [task, await loadChain(db, task, keys)] as const));
  return { keys, chains: Object.fromEntries(chains) as Connections["chains"], capCents, spentTodayMicroUsd, quarantine: Object.fromEntries([...until].map(([code, ms]) => [code, new Date(ms).toISOString()])) };
}

async function loadKeys(db: Db): Promise<Connections["keys"]> {
  const entries = await Promise.all(PROVIDERS.map(async (provider) => [provider, await loadState(db, provider)] as const));
  return Object.fromEntries(entries) as Connections["keys"];
}

async function loadState(db: Db, provider: Provider): Promise<Connection | null> {
  const value = await getSetting(db, stateOf(provider));
  return value ? (JSON.parse(value) as Connection) : null;
}

async function saveState(db: Db, provider: Provider, last4: string, health: Health, endpoint?: Endpoint): Promise<void> {
  const before = await loadState(db, provider);
  const current = endpoint ?? before?.endpoint;
  // Outra chave pode ser de um plano pago: a marca de gratuita é da chave, e não do provedor.
  // Na NVIDIA o acesso comum é por créditos grátis, então a chave nova já entra marcada.
  const free = before?.last4 === last4 ? before.free : provider === "nvidia" || undefined;
  const state: Connection = { last4, health, checkedAt: new Date().toISOString(), ...(current && { endpoint: current }), ...(free && { free }) };
  await setSetting(db, stateOf(provider), JSON.stringify(state));
}

/** Os modelos que a pessoa pode escolher em um provedor ligado. */
export const modelsOf = (provider: Provider, connection: Connection | null): readonly Model[] =>
  provider === "custom" ? (connection?.endpoint ? [connection.endpoint.model] : []) : CATALOG[provider].models;

/** O que o MiraVagas usaria deste provedor sem a pessoa dizer nada. */
function suggestion(provider: Provider, task: Task, keys: Connections["keys"]): Choice[] {
  const models = keys[provider] ? modelsOf(provider, keys[provider]) : [];
  const model = models.find(({ id }) => id === CATALOG[provider].suggested[task]) ?? models[0];
  return model ? [choiceOf(provider, model, keys)] : [];
}

const choiceOf = (provider: Provider, model: Model, keys: Connections["keys"]): Choice => {
  const { endpoint, free } = keys[provider] ?? {};
  return { provider, model, ...(endpoint && { url: endpoint.url }), ...(free && { free }) };
};

/** O nome como a API da NVIDIA usa: "nvidia/nemotron-3-ultra-550b-a55b". */
const MODEL_ID = /^[\w./:@+-]{1,120}$/;

/** "anthropic:claude-opus-5-6" */
export const codeOf = ({ provider, model }: Choice) => `${provider}:${model.id}`;

export function parseChoice(value: string | null, keys: Connections["keys"]): Choice | null {
  const [, name, id] = /^([a-z]+):(.+)$/.exec(value ?? "") ?? [];
  const provider = PROVIDERS.find((candidate) => candidate === name);
  if (!provider || !keys[provider]) return null;
  const model = modelsOf(provider, keys[provider]).find((candidate) => candidate.id === id) ?? typed(provider, id);
  return model ? choiceOf(provider, model, keys) : null;
}

/** Um modelo que a pessoa escreveu. Só em provedor aberto, que não cobra por token. */
const typed = (provider: Provider, id = ""): Model | undefined => (CATALOG[provider].open && MODEL_ID.test(id) ? { id, name: id, input: 0, output: 0 } : undefined);

/** Põe no fim da ordem um modelo da NVIDIA que não está no catálogo. O nome é conferido na lista dela. */
export async function addTypedModel(db: Db, task: string, input: unknown, deps: Deps = {}): Promise<void> {
  const known = TASKS.find((candidate) => candidate === task);
  if (!known) throw new TypeError("Tarefa desconhecida.");
  const { model } = (input ?? {}) as Record<string, unknown>;
  const id = typeof model === "string" ? model.trim() : "";
  if (!MODEL_ID.test(id)) throw new InvalidInput({ model: id ? "Escreva o nome como aparece no site da NVIDIA, sem espaços." : "Escreva o nome do modelo." });
  const chain = await loadChain(db, known);
  if (chain.some((choice) => choice.provider === "nvidia" && choice.model.id === id)) throw new InvalidInput({ model: "Este modelo já está na ordem." });
  if (chain.length >= MAX_CHAIN) throw new InvalidInput({ model: `A ordem vai até ${MAX_CHAIN}. Tire um antes.` });
  try {
    if (!(await listModels("nvidia", deps.fetch ?? fetch)).includes(id)) throw new InvalidInput({ model: "A NVIDIA não oferece um modelo com este nome agora. Confira em build.nvidia.com/models." });
  } catch (error) {
    if (error instanceof AiError) throw new InvalidInput({ model: `Não deu para conferir o nome. ${error.message}` });
    throw error;
  }
  await saveChain(db, known, [...chain.map(codeOf), `nvidia:${id}`]);
}

/**
 * Quem faz a tarefa, na ordem. Sem a pessoa dizer nada, são todas as IAs ligadas,
 * cada uma com o modelo sugerido: ligar a segunda chave já cria a reserva.
 */
export async function loadChain(db: Db, task: Task, connected?: Connections["keys"]): Promise<Choice[]> {
  const keys = connected ?? (await loadKeys(db));
  const [saved, first] = await Promise.all([getSetting(db, chainOf(task)), getSetting(db, modelOf(task))]);
  const own = ((saved ? JSON.parse(saved) : []) as string[]).flatMap((code) => parseChoice(code, keys) ?? []);
  if (own.length > 0) return own;
  const chosen = parseChoice(first, keys);
  return [...(chosen ? [chosen] : []), ...PROVIDERS.filter((provider) => provider !== chosen?.provider).flatMap((provider) => suggestion(provider, task, keys))];
}

export async function saveChain(db: Db, task: string, codes: unknown): Promise<void> {
  const known = TASKS.find((candidate) => candidate === task);
  const keys = await loadKeys(db);
  const valid = Array.isArray(codes) && codes.length > 0 && codes.length <= MAX_CHAIN && new Set(codes).size === codes.length;
  if (!known || !valid || !codes.every((code) => typeof code === "string" && parseChoice(code, keys))) throw new TypeError("Modelo ou tarefa desconhecida.");
  await setSetting(db, chainOf(known), JSON.stringify(codes));
}

/** Chave nova entra no fim da ordem que a pessoa montou. Se o endereço próprio trocou de modelo, o novo fica no lugar do antigo. */
async function joinChains(db: Db, provider: Provider, replaced?: string): Promise<void> {
  await welcomeBack(db, provider);
  const keys = await loadKeys(db);
  for (const task of TASKS) {
    const saved = await getSetting(db, chainOf(task));
    const [suggested] = suggestion(provider, task, keys);
    if (!saved || !suggested) continue;
    const old = replaced && `${provider}:${replaced}`;
    const codes = [...new Set((JSON.parse(saved) as string[]).map((code) => (code === old ? codeOf(suggested) : code)))];
    if (codes.some((code) => code.startsWith(`${provider}:`))) await setSetting(db, chainOf(task), JSON.stringify(codes));
    else await setSetting(db, chainOf(task), JSON.stringify([...codes, codeOf(suggested)].slice(-MAX_CHAIN)));
  }
}

/** Confere a chave com o provedor antes de guardar. Só a que ele recusa fica de fora. */
export async function connectKey(db: Db, input: unknown, deps: Deps = {}): Promise<Provider> {
  const { key: rawKey, provider: rawProvider } = (input ?? {}) as Record<string, unknown>;
  const key = typeof rawKey === "string" ? rawKey.trim() : "";
  if (!key) throw new InvalidInput({ key: "Cole a chave aqui." });
  if (!/^[\x21-\x7e]{20,400}$/.test(key)) throw new InvalidInput({ key: "Isso não parece uma chave de API. Copie de novo, inteira." });

  const provider = PROVIDERS.find((candidate) => candidate === rawProvider && candidate !== "custom") ?? detectProvider(key);
  if (!provider) throw new InvalidInput({ provider: "Não reconheci de quem é esta chave. Escolha o provedor." });

  const failure = await check(provider, key, deps);
  if (failure?.failure === "key") {
    throw new InvalidInput({ key: `${failure.message} Confira se copiou inteira e se ela ainda existe.` });
  }
  await saveSecret(db, secretOf(provider), key, deps.cipherKey ?? loadKey());
  await saveState(db, provider, key.slice(-4), healthFrom(failure));
  await joinChains(db, provider);
  return provider;
}

/** O endereço próprio. Sem preço, ele conta como grátis, que é o caso de um modelo neste computador. */
export async function connectEndpoint(db: Db, input: unknown, deps: Deps = {}): Promise<void> {
  const fields = (input ?? {}) as Record<string, unknown>;
  const text = (name: string) => (typeof fields[name] === "string" ? fields[name].trim() : "");
  const errors: Record<string, string> = {};
  const url = parseEndpointUrl(text("url"));
  if (url instanceof TypeError) errors.url = url.message;
  const id = text("model");
  if (!MODEL_ID.test(id)) errors.model = id ? "Escreva o nome do modelo como o servidor o chama, sem espaços." : "Escreva o nome do modelo.";
  const [price, output] = (["input", "output"] as const).map((name) => {
    const value = text(name).replace(",", ".");
    if (/^(\d{1,4}(\.\d{1,4})?)?$/.test(value)) return Number(value);
    errors[name] = "Escreva só o valor em dólares, como 0,33.";
    return 0;
  }) as [number, number];
  let key = text("key");
  if (key && !/^[\x21-\x7e]{1,400}$/.test(key)) errors.key = "Isso não parece uma chave. Copie de novo, inteira.";
  if (Object.keys(errors).length > 0 || url instanceof TypeError) throw new InvalidInput(errors);

  // Mudou só o modelo ou o preço: a chave continua. Para outro endereço ela não vai.
  const current = await loadState(db, "custom");
  if (!key && current?.last4 && current.endpoint?.url === url) {
    const saved = await readKey(db, "custom", deps);
    if (typeof saved === "string") key = saved;
  }
  const failure = await check("custom", key, deps, url);
  if (failure?.failure === "key") throw new InvalidInput({ key: key ? failure.message : "Este endereço pede uma chave." });

  if (key) await saveSecret(db, secretOf("custom"), key, deps.cipherKey ?? loadKey());
  else await deleteSettings(db, [secretOf("custom")]);
  await saveState(db, "custom", key.slice(-4), healthFrom(failure), { url, model: { id, name: id, input: price, output } });
  await joinChains(db, "custom", current?.endpoint?.model.id);
}

/** Rede de casa ou o próprio computador: só ali a chave pode ir sem HTTPS. */
const LOCAL = /^(localhost|.+\.local|.+\.localhost|host\.docker\.internal|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|\[::1\])$/;

/** Aceita o que a pessoa costuma colar: sem protocolo, com barra no fim ou com o caminho inteiro da conversa. */
function parseEndpointUrl(value: string): string | TypeError {
  if (!value) return new TypeError("Cole o endereço da API.");
  const typed = /^[a-z][a-z\d+.-]*:\/\//i.test(value) ? value : `${LOCAL.test(value.split(/[:/]/)[0] ?? "") ? "http" : "https"}://${value}`;
  if (!URL.canParse(typed)) return new TypeError("Isso não é um endereço. Exemplo: http://localhost:11434/v1");
  const { protocol, hostname, origin, pathname, username, password } = new URL(typed);
  if (protocol !== "https:" && !(protocol === "http:" && LOCAL.test(hostname))) return new TypeError("Fora da sua rede, o endereço precisa começar com https.");
  if (username || password) return new TypeError("A chave vai no campo dela, e não no endereço.");
  const path = pathname.replace(/\/(chat\/completions|models)?\/?$/, "").replace(/\/+$/, "");
  return origin + (path || "/v1");
}

/** Testa a chave guardada. Devolve o que o provedor disse, ou `null` se está tudo certo. */
export async function testConnection(db: Db, provider: Provider, deps: Deps = {}): Promise<string | null> {
  const key = await readKey(db, provider, deps);
  if (key instanceof AiError) return key.message;
  const failure = await check(provider, key, deps, (await loadState(db, provider))?.endpoint?.url);
  if (!failure) await welcomeBack(db, provider);
  await saveState(db, provider, key.slice(-4), healthFrom(failure));
  return failure?.message ?? null;
}

async function check(provider: Provider, key: string, deps: Deps, url?: string): Promise<AiError | null> {
  try {
    await checkKey(provider, { key, url, fetch: deps.fetch ?? fetch });
    return null;
  } catch (error) {
    if (error instanceof AiError) return error;
    throw error;
  }
}

/** Sem internet ou com o provedor fora do ar, a chave fica guardada, mas sem confirmação. */
function healthFrom(failure: AiError | null): Health {
  if (!failure) return "ok";
  if (failure.failure === "key") return "refused";
  return failure.failure === "credit" ? "no_credit" : "unconfirmed";
}

export async function removeKey(db: Db, provider: Provider): Promise<void> {
  await welcomeBack(db, provider);
  await deleteSettings(db, [secretOf(provider), stateOf(provider)]);
}

/** A chave aberta, só para quem vai chamar o provedor. */
export async function readKey(db: Db, provider: Provider, deps: Deps = {}): Promise<string | AiError> {
  try {
    const key = await readSecret(db, secretOf(provider), deps.cipherKey ?? loadKey());
    if (key === null && provider === "custom") return "";
    return key ?? new AiError("no_provider", `Não há chave ${ofProvider(provider)} guardada.`);
  } catch (error) {
    if (!(error instanceof UnreadableSecretError)) throw error;
    const state = await loadState(db, provider);
    await saveState(db, provider, state?.last4 ?? "", "unreadable");
    return new AiError("key", `A chave ${ofProvider(provider)} não abre mais neste computador. Cole de novo.`);
  }
}

/* ---------- Cota do dia ---------- */

/** Fica no banco, e não só no processo: na nuvem cada chamada pode cair em outra máquina. */
const QUARANTINE = "ai.quota.";

/** Quem está sem cota hoje, e até quando, em milissegundos. */
export async function loadQuarantine(db: Db, now = Date.now()): Promise<Map<string, number>> {
  const rows = await db.setting.findMany({ where: { key: { startsWith: QUARANTINE } }, select: { key: true, value: true } });
  return new Map(rows.map(({ key, value }) => [key.slice(QUARANTINE.length), Number(value)] as const).filter(([, until]) => until > now));
}

/** A cota do dia acabou: ninguém mais chama este modelo até ela voltar. */
export async function quarantine(db: Db, choice: Choice, retryAfter?: number): Promise<void> {
  await setSetting(db, QUARANTINE + codeOf(choice), String(quotaReturns(choice.provider, retryAfter)));
}

/** Chave nova ou testada: vale tentar de novo já. */
async function welcomeBack(db: Db, provider: Provider): Promise<void> {
  warmUp(provider);
  await db.setting.deleteMany({ where: { key: { startsWith: `${QUARANTINE}${provider}:` } } });
}

/** "Chave em plano gratuito": os tokens continuam no registro, e o custo passa a ser zero. */
export async function saveFree(db: Db, provider: Provider, free: unknown): Promise<void> {
  const state = await loadState(db, provider);
  if (!state || typeof free !== "boolean") throw new TypeError("Não há chave deste provedor.");
  // JSON.stringify deixa de fora o que é undefined.
  await setSetting(db, stateOf(provider), JSON.stringify({ ...state, free: free || undefined }));
}

/** O uso real também conta como teste: Conexões mostra o que aconteceu na última chamada. */
export async function noteUse(db: Db, provider: Provider, failure: AiError | null): Promise<void> {
  if (failure && failure.failure !== "key" && failure.failure !== "credit") return;
  const state = await loadState(db, provider);
  if (state) await saveState(db, provider, state.last4, healthFrom(failure));
}

export async function loadCapCents(db: Db): Promise<number> {
  const value = await getSetting(db, CAP);
  return value === null ? DEFAULT_CAP_CENTS : Number(value);
}

export async function saveCap(db: Db, input: unknown): Promise<void> {
  const { cap } = (input ?? {}) as Record<string, unknown>;
  const cents = typeof cap === "string" ? parseMoney(cap) : null;
  if (cents === null) throw new InvalidInput({ cap: "Escreva só o valor em dólares, como 1 ou 2,50." });
  if (cents > MAX_CAP_CENTS) throw new InvalidInput({ cap: "O teto vai até US$ 1.000 por dia." });
  await setSetting(db, CAP, String(cents));
}

/** Desde a meia-noite deste computador. Dado de exemplo tem provedor próprio e não entra. */
export async function spentToday(db: Db, now = new Date()): Promise<number> {
  const where = {
    createdAt: { gte: new Date(now.getFullYear(), now.getMonth(), now.getDate()) },
    provider: { in: [...PROVIDERS] },
    task: { not: "agent" as const },
  };
  // O material também guarda o que custou, para mostrar na tela dele. A conta é só do registro.
  const { _sum } = await db.triageLog.aggregate({ where, _sum: { costMicroUsd: true } });
  return _sum.costMicroUsd ?? 0;
}
