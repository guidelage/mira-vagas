import Anthropic from "@anthropic-ai/sdk";
import { CATALOG, costMicroUsd, fallbackPrice, ofProvider, theProvider, type Model, type Provider } from "./catalog.ts";
import { AiError, type Usage } from "./errors.ts";

/*
 * Uma porta só para todos os provedores: pergunta e esquema entram, JSON e uso
 * saem. Quem decide teto, registro e modelo é o run.ts.
 *
 * Nada é guardado do outro lado além do que cada provedor exige: OpenAI e Gemini
 * recebem store: false.
 */

export type Fetch = typeof fetch;

export interface Question {
  system: string;
  user: string;
  /** Todos os campos obrigatórios e additionalProperties: false, que é o que todos aceitam. */
  schema: { name: string; schema: Record<string, unknown> };
  maxTokens: number;
  /** Quanto o modelo pensa antes de responder. Só a Anthropic e a Groq usam; sem dizer nada, "medium". */
  effort?: "low" | "medium";
  /**
   * Zero para a mesma pergunta render quase a mesma resposta. Os modelos atuais da
   * Anthropic recusam qualquer valor, então para ela nem vai. Quem recusar por conta
   * própria recebe o pedido de novo, sem isto.
   */
  temperature?: number;
  /** Quanto esperar pela resposta inteira. */
  timeoutMs?: number;
}

export interface Answer extends Usage {
  json: unknown;
}

interface Call {
  /** Vazia só em endereço próprio que não pede chave. */
  key: string;
  fetch: Fetch;
  /** A base do endereço próprio. Os outros têm a sua em URLS. */
  url?: string;
}

const ANSWER_TIMEOUT = 240_000;
const CHECK_TIMEOUT = 15_000;

const URLS = {
  anthropic: "https://api.anthropic.com",
  openai: "https://api.openai.com/v1",
  gemini: "https://generativelanguage.googleapis.com/v1beta",
  groq: "https://api.groq.com/openai/v1",
  nvidia: "https://integrate.api.nvidia.com/v1",
  openrouter: "https://openrouter.ai/api/v1",
} satisfies Record<Exclude<Provider, "custom">, string>;

const authorization = (provider: Provider, key: string): Record<string, string> =>
  provider === "gemini" ? { "x-goog-api-key": key } : key ? { authorization: `Bearer ${key}` } : {};

/** Pergunta e devolve o JSON pronto para conferir. Lança AiError em qualquer outro desfecho. */
export async function ask(provider: Provider, model: Model, question: Question, call: Call): Promise<Answer> {
  return provider === "anthropic" ? askAnthropic(model, question, call) : askHttp(provider, model, question, call);
}

/** Pergunta ao provedor se a chave vale. Não gasta token. */
export async function checkKey(provider: Provider, call: Call): Promise<void> {
  if (provider === "anthropic") {
    try {
      await anthropic(call.key, call.fetch, CHECK_TIMEOUT).models.list({ limit: 1 });
    } catch (error) {
      throw fromAnthropic(error);
    }
    return;
  }
  if (provider === "nvidia") return checkNvidia(call);
  // Na OpenRouter a lista de modelos é pública e aceitaria qualquer chave.
  const path = { openai: "/models", gemini: "/models?pageSize=1", groq: "/models", openrouter: "/key", custom: "/models" }[provider];
  await request(provider, path, { headers: authorization(provider, call.key) }, CHECK_TIMEOUT, call);
}

/**
 * A lista de modelos da NVIDIA é pública e responde até sem chave. Quem confere a chave é a
 * conversa: um pedido sem mensagem é recusado antes de gastar, e o motivo diz se ela vale.
 */
async function checkNvidia(call: Call): Promise<void> {
  const init = { method: "POST", headers: { "content-type": "application/json", ...authorization("nvidia", call.key) }, body: JSON.stringify({ model: CATALOG.nvidia.suggested.triage, messages: [], max_tokens: 1 }) };
  try {
    await request("nvidia", "/chat/completions", init, CHECK_TIMEOUT, call);
  } catch (error) {
    if (!(error instanceof AiError) || error.failure !== "request") throw error;
  }
}

/** Os modelos que o provedor oferece agora, pelo nome que a API usa. */
export async function listModels(provider: "nvidia", fetch: Fetch): Promise<string[]> {
  const { data } = await request(provider, "/models", {}, CHECK_TIMEOUT, { key: "", fetch });
  return Array.isArray(data) ? data.flatMap((model: { id?: unknown } | null) => (typeof model?.id === "string" ? model.id : [])) : [];
}

/* ---------- Anthropic, pelo SDK oficial ---------- */

/** Endereço e credencial explícitos: variável de ambiente do computador não desvia a chave da pessoa. Quem tenta de novo é o run.ts. */
const anthropic = (apiKey: string, fetch: Fetch, timeout: number) =>
  new Anthropic({ apiKey, authToken: null, baseURL: URLS.anthropic, maxRetries: 0, timeout, fetch });

async function askAnthropic(model: Model, { system, user, schema, maxTokens, effort = "medium", timeoutMs = ANSWER_TIMEOUT }: Question, { key, fetch }: Call): Promise<Answer> {
  let message: Anthropic.Beta.BetaMessage;
  try {
    message = await anthropic(key, fetch, timeoutMs)
      .beta.messages.stream({
        model: model.id,
        max_tokens: maxTokens,
        system,
        messages: [{ role: "user", content: user }],
        output_config: { effort, format: { type: "json_schema", schema: schema.schema } },
        // Pedido recusado por engano é refeito em outro modelo na mesma chamada. O Haiku não aceita.
        ...(model.id.includes("haiku") ? {} : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }),
      })
      .finalMessage();
  } catch (error) {
    throw fromAnthropic(error);
  }

  const usage = anthropicUsage(message, model);
  if (message.stop_reason === "refusal") throw refused("anthropic", usage);
  if (message.stop_reason === "max_tokens" || message.stop_reason === "model_context_window_exceeded") throw cut("anthropic", usage);
  if (message.stop_reason !== "end_turn") throw badFormat("anthropic", usage);
  const text = message.content.findLast((block) => block.type === "text");
  return { ...usage, json: parse("anthropic", text?.text, usage) };
}

/** Com troca de modelo, cada tentativa tem o próprio preço, e só `iterations` conta todas. */
function anthropicUsage({ usage, model: served }: Anthropic.Beta.BetaMessage, model: Model): Usage {
  const attempts = usage.iterations?.length ? usage.iterations : [{ ...usage, model: served }];
  return attempts.reduce<Usage>(
    (total, attempt) => {
      const tokensIn = attempt.input_tokens + (attempt.cache_creation_input_tokens ?? 0) + (attempt.cache_read_input_tokens ?? 0);
      const price = ("model" in attempt && attempt.model && fallbackPrice(attempt.model)) || model;
      return {
        tokensIn: total.tokensIn + tokensIn,
        tokensOut: total.tokensOut + attempt.output_tokens,
        costMicroUsd: total.costMicroUsd + costMicroUsd(price, tokensIn, attempt.output_tokens),
      };
    },
    { tokensIn: 0, tokensOut: 0, costMicroUsd: 0 },
  );
}

function fromAnthropic(error: unknown): AiError {
  if (error instanceof Anthropic.APIConnectionTimeoutError) return timedOut("anthropic");
  if (error instanceof Anthropic.APIConnectionError) return offline("anthropic");
  if (error instanceof Anthropic.APIError && typeof error.status === "number") {
    return fromStatus("anthropic", error.status, error.message, error.headers?.get("retry-after"));
  }
  if (error instanceof AiError) return error;
  // Fluxo interrompido no meio, ou JSON partido.
  return badFormat("anthropic");
}

/* ---------- Os outros, por HTTP ---------- */

type Json = Record<string, unknown>;

/** O jeito de pedir JSON. Endereço próprio e modelo aberto podem não conhecer o primeiro. */
type Format = "schema" | "object" | "text";

interface Wire {
  path: (model: string) => string;
  body: (model: string, question: Question, format: Format) => Json;
  read: (reply: Json, model: Model) => { text: string | undefined; stop: "ok" | "cut" | "refusal"; usage: Usage };
}

const count = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : 0);

const WIRES: Record<Exclude<Provider, "anthropic">, Wire> = {
  openai: {
    path: () => "/responses",
    body: (model, { system, user, schema, maxTokens, temperature }) => ({
      model,
      instructions: system,
      input: user,
      max_output_tokens: maxTokens,
      ...degrees(temperature),
      store: false,
      text: { format: { type: "json_schema", strict: true, ...schema } },
    }),
    read: (reply, model) => {
      const { output = [], incomplete_details: incomplete, usage } = reply as {
        output?: { type: string; content?: { type: string; text?: string }[] }[];
        incomplete_details?: { reason?: string } | null;
        usage?: { input_tokens?: number; output_tokens?: number };
      };
      const parts = output.filter(({ type }) => type === "message").flatMap(({ content }) => content ?? []);
      const refusal = parts.some(({ type }) => type === "refusal") || incomplete?.reason === "content_filter";
      return {
        text: parts.filter(({ type }) => type === "output_text").map(({ text }) => text).join(""),
        stop: refusal ? "refusal" : incomplete ? "cut" : "ok",
        usage: priced(model, count(usage?.input_tokens), count(usage?.output_tokens)),
      };
    },
  },
  gemini: {
    path: (model) => `/models/${encodeURIComponent(model)}:generateContent`,
    body: (_model, { system, user, schema, maxTokens, temperature }) => ({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: user }] }],
      generationConfig: { maxOutputTokens: maxTokens, ...degrees(temperature), responseMimeType: "application/json", responseJsonSchema: schema.schema },
      store: false,
    }),
    read: (reply, model) => {
      const { candidates, usageMetadata: usage } = reply as {
        candidates?: { finishReason?: string; content?: { parts?: { text?: string; thought?: boolean }[] } }[];
        usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number };
      };
      const candidate = candidates?.[0];
      const reason = candidate?.finishReason;
      return {
        text: candidate?.content?.parts?.filter(({ thought }) => !thought).map(({ text }) => text).join(""),
        // Sem candidato, ou com SAFETY, SPII e afins, o pedido foi barrado por um filtro.
        stop: reason === "STOP" ? "ok" : reason === "MAX_TOKENS" ? "cut" : "refusal",
        usage: priced(model, count(usage?.promptTokenCount), count(usage?.candidatesTokenCount) + count(usage?.thoughtsTokenCount)),
      };
    },
  },
  groq: chat(({ schema, maxTokens, effort = "medium" }) => ({
    // Na cota grátis, pergunta e limite de resposta somados não podem passar de 8 mil tokens por minuto.
    max_completion_tokens: effort === "low" ? Math.min(maxTokens, 2_500) : maxTokens,
    reasoning_effort: effort,
    response_format: strict(schema),
  })),
  // Só servidores que respeitam o formato pedido.
  openrouter: chat(({ schema, maxTokens }) => ({ max_tokens: maxTokens, response_format: strict(schema), provider: { require_parameters: true } })),
  nvidia: chat(flexible),
  custom: chat(flexible),
};

/** Cada modelo aceita um tanto do formato: começa pelo mais exigente, e quem recusa recebe o próximo. */
const FLEXIBLE: readonly Provider[] = ["nvidia", "custom"];
function flexible({ schema, maxTokens }: Question, format: Format): Json {
  return {
    max_tokens: maxTokens,
    ...(format === "schema" && { response_format: strict(schema) }),
    ...(format === "object" && { response_format: { type: "json_object" } }),
  };
}

const degrees = (temperature?: number) => (temperature === undefined ? {} : { temperature });

function strict(schema: Question["schema"]) {
  return { type: "json_schema", json_schema: { strict: true, ...schema } };
}

/** O formato de conversa da OpenAI, que Groq, OpenRouter e a maioria dos servidores locais falam. */
function chat(options: (question: Question, format: Format) => Json): Wire {
  return {
    path: () => "/chat/completions",
    body: (model, question, format) => ({
      model,
      messages: [
        // Sem o esquema garantido pelo servidor, ele vai escrito no pedido.
        { role: "system", content: format === "schema" ? question.system : `${question.system}\n\nResponda só com um objeto JSON que siga este esquema:\n${JSON.stringify(question.schema.schema)}` },
        { role: "user", content: question.user },
      ],
      ...degrees(question.temperature),
      ...options(question, format),
    }),
    read: (reply, model) => {
      const { choices, usage } = reply as {
        choices?: { finish_reason?: string; message?: { content?: string | null; refusal?: string | null } }[];
        usage?: { prompt_tokens?: number; completion_tokens?: number; cost?: number };
      };
      const choice = choices?.[0];
      const refusal = Boolean(choice?.message?.refusal) || choice?.finish_reason === "content_filter";
      const estimate = priced(model, count(usage?.prompt_tokens), count(usage?.completion_tokens));
      // A OpenRouter diz quanto cobrou de verdade.
      const costMicroUsd = typeof usage?.cost === "number" ? Math.ceil(usage.cost * 1_000_000) : estimate.costMicroUsd;
      return {
        text: choice?.message?.content ?? undefined,
        stop: refusal ? "refusal" : choice?.finish_reason === "length" ? "cut" : "ok",
        usage: { ...estimate, costMicroUsd },
      };
    },
  };
}

const priced = (model: Model, tokensIn: number, tokensOut: number): Usage => ({
  tokensIn,
  tokensOut,
  costMicroUsd: costMicroUsd(model, tokensIn, tokensOut),
});

/** O formato que cada servidor aceitou. Descobrir de novo custaria um pedido recusado por anúncio. */
const formats = new Map<string, Format>();
const NEXT_FORMAT: Record<Format, Format | null> = { schema: "object", object: "text", text: null };

/** Quem já recusou a temperatura neste processo. Modelo que pensa antes de responder costuma recusar. */
const fixedTemperature = new Set<string>();

async function askHttp(provider: Exclude<Provider, "anthropic">, model: Model, asked: Question, call: Call): Promise<Answer> {
  const wire = WIRES[provider];
  const server = `${call.url ?? provider} ${model.id}`;
  let question = fixedTemperature.has(server) ? { ...asked, temperature: undefined } : asked;
  const adapts = FLEXIBLE.includes(provider);
  let format = (adapts && formats.get(server)) || "schema";
  for (;;) {
    const init = {
      method: "POST",
      headers: { "content-type": "application/json", ...authorization(provider, call.key) },
      body: JSON.stringify(wire.body(model.id, question, format)),
    };
    let reply: Json;
    try {
      reply = await request(provider, wire.path(model.id), init, question.timeoutMs ?? ANSWER_TIMEOUT, call);
    } catch (error) {
      if (error instanceof TemperatureRefused && question.temperature !== undefined) {
        fixedTemperature.add(server);
        question = { ...question, temperature: undefined };
        continue;
      }
      const next = NEXT_FORMAT[format];
      if (!adapts || !next || !(error instanceof AiError) || error.failure !== "request") throw error;
      format = next;
      continue;
    }
    if (adapts) formats.set(server, format);
    const { text, stop, usage } = wire.read(reply, model);
    if (stop === "refusal") throw refused(provider, usage);
    if (stop === "cut") throw cut(provider, usage);
    return { ...usage, json: parse(provider, adapts ? onlyJson(text) : text, usage) };
  }
}

/** Modelo aberto costuma pensar em voz alta ou cercar o JSON com texto. */
function onlyJson(text = ""): string {
  const answer = text.replace(/<think>[\s\S]*?<\/think>/g, "");
  return answer.slice(answer.indexOf("{"), answer.lastIndexOf("}") + 1);
}

async function request(provider: Exclude<Provider, "anthropic">, path: string, init: RequestInit, timeout: number, { fetch, url }: Call): Promise<Json> {
  const base = provider === "custom" ? url : URLS[provider];
  if (!base) throw new TypeError("Endereço próprio sem endereço.");
  let response: Response;
  let body: string;
  try {
    response = await fetch(base + path, { ...init, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(timeout) });
    body = await response.text();
  } catch (error) {
    throw error instanceof Error && error.name === "TimeoutError" ? timedOut(provider) : offline(provider);
  }
  if (!response.ok) throw fromStatus(provider, response.status, body, response.headers.get("retry-after"));
  try {
    const reply = JSON.parse(body) as Json;
    // A OpenRouter devolve 200 com o erro dentro quando o servidor de trás falha.
    const { error } = reply as { error?: { code?: unknown } | null };
    if (error) throw fromStatus(provider, typeof error.code === "number" ? error.code : 502, JSON.stringify(error));
    return reply;
  } catch (error) {
    throw error instanceof AiError ? error : badFormat(provider);
  }
}

/* ---------- O que a pessoa lê quando dá errado ---------- */

/** O modelo não deixa escolher a temperatura: o mesmo pedido vai de novo sem ela. */
class TemperatureRefused extends AiError {}

/** O corpo do erro só serve para classificar. Ele nunca é mostrado, porque alguns repetem a chave. */
function fromStatus(provider: Provider, status: number, body: string, retryAfter?: string | null): AiError {
  const who = theProvider(provider);
  const of = ofProvider(provider);
  // O Google fala em "billing" até no limite por minuto da cota grátis. Em um 429, a palavra não quer dizer falta de crédito.
  // A OpenRouter responde 404 quando nenhum servidor aceita tudo o que foi pedido.
  if (((status === 400 || status === 422) && /temperature/i.test(body)) || (status === 404 && /requested parameters/i.test(body))) {
    return new TemperatureRefused("request", `${who} recusou o pedido (erro ${status}).`);
  }
  if (status === 402 || /credit balance|insufficient_quota|insufficient credits|credits? (are |is |have been )?(depleted|exhausted)/i.test(body) || (status !== 429 && /billing/i.test(body))) {
    return new AiError("credit", `A conta ${of} está sem crédito.`);
  }
  if (status === 429) {
    if (/PerDay|quota_exceeded|per day/i.test(body)) return new AiError("quota", `A cota de hoje ${of} acabou.`, undefined, waitIn(body, retryAfter));
    return new AiError("rate", `${who} pediu para esperar: limite de uso por minuto.`, undefined, waitIn(body, retryAfter));
  }
  // A NVIDIA responde 403 "Authorization failed" para chave que não existe.
  if (status === 401 || (provider === "nvidia" && status === 403) || /API_KEY_INVALID|invalid_api_key/.test(body)) return new AiError("key", `${who} não aceitou a chave.`);
  if (status === 403) return new AiError("permission", `A chave ${of} não tem permissão para isto.`);
  if (status === 404) return new AiError("model", `${who} não oferece este modelo para a sua conta.`);
  if (status === 408 || status === 504) return timedOut(provider);
  if (status === 413) return new AiError("size", `O pedido é grande demais para o plano da conta ${of}.`);
  if (status >= 500) return new AiError("provider", `${who} está fora do ar agora.`, undefined, waitIn(body, retryAfter));
  return new AiError("request", `${who} recusou o pedido (erro ${status}).`);
}

/** O cabeçalho em segundos, o "retryDelay" do Google ou o "try again in 7.66s" da OpenAI e da Groq. */
function waitIn(body: string, header?: string | null): number | undefined {
  if (header && Number(header) >= 0) return Number(header) * 1_000;
  const google = /"retryDelay":\s*"([\d.]+)s"/.exec(body);
  if (google) return Number(google[1]) * 1_000;
  const text = /try again in (?:(\d+)m)?([\d.]+)(ms|s)\b/i.exec(body);
  return text ? Number(text[1] ?? 0) * 60_000 + Number(text[2]) * (text[3] === "ms" ? 1 : 1_000) : undefined;
}

const offline = (provider: Provider) => new AiError("offline", `${theProvider(provider)} não respondeu. Confira a internet.`);
const timedOut = (provider: Provider) => new AiError("timeout", `${theProvider(provider)} demorou demais para responder.`);
const refused = (provider: Provider, usage: Usage) =>
  new AiError("refusal", `O modelo ${ofProvider(provider)} não quis ler este texto. Tente outro modelo.`, usage);
const cut = (provider: Provider, usage: Usage) =>
  new AiError("cut", `A resposta ${ofProvider(provider)} foi cortada no meio. Tente outro modelo.`, usage);
const badFormat = (provider: Provider, usage?: Usage) =>
  new AiError("format", `A resposta ${ofProvider(provider)} veio incompleta.`, usage);

function parse(provider: Provider, text: string | undefined, usage: Usage): unknown {
  try {
    return JSON.parse(text ?? "");
  } catch {
    throw badFormat(provider, usage);
  }
}
