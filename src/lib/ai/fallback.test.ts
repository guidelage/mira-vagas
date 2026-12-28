import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import type { Db } from "../db/client.ts";
import { memoryDb } from "../db/testing.ts";
import { loadHistory } from "../evals/history.ts";
import { loadUsage } from "../evals/usage.ts";
import { InvalidInput } from "../profiles/input.ts";
import { codeOf, connectEndpoint, connectKey, loadChain, loadConnections, removeKey, saveCap, saveChain, saveFree, testConnection, type Deps } from "./connections.ts";
import { AiError } from "./errors.ts";
import { quotaReturns, resting, warmUp } from "./pace.ts";
import { runJob, type Job } from "./run.ts";
import { fakeFetch, geminiReply, openRouterReply, type Sent } from "./testing.ts";

const cipherKey = Buffer.alloc(32, 3);
const GEMINI = "AIzaTeste00000000000000000-E5f6";
const GROQ = "gsk_teste00000000000000000-I9j0";
const accepts: Deps = { ...fakeFetch(() => ({ body: { data: [] } })), cipherKey };
const GOOD = '{"ok":true}';
const groqReply = () => openRouterReply(GOOD, { usage: { prompt_tokens: 1_000, completion_tokens: 500 } });
const minute = { status: 429, body: { error: { code: 429, message: "check your plan and billing details", details: [{ quotaId: "GenerateRequestsPerMinutePerProject" }, { retryDelay: "3s" }] } } };
const isGemini = (sent: Sent) => sent.url.includes("googleapis");

let db: Db;
let profileId: string;
before(async () => {
  db = await memoryDb();
  profileId = (await db.profile.create({ data: { name: "Teste" } })).id;
});
beforeEach(async () => {
  warmUp();
  await db.setting.deleteMany();
  await db.triageLog.deleteMany();
});
after(() => db.$disconnect());

const job: Omit<Job<unknown>, "profileId"> = {
  system: "Leia.", user: "Texto", schema: { name: "resposta", schema: { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"], additionalProperties: false } },
  maxTokens: 4_000, task: "triage", effort: "low", promptVersion: "teste-1", minTokens: 500, parse: (json) => json,
};

/** Roda uma chamada com rede de mentira, guardando esperas e avisos. */
function attempt(answer: Parameters<typeof fakeFetch>[0], extra: Deps = {}) {
  const { fetch, sent } = fakeFetch(answer);
  const waits: number[] = [];
  const notices: (string | null)[] = [];
  const deps: Deps = { fetch, cipherKey, sleep: async (ms) => void waits.push(ms), onNotice: (notice) => void notices.push(notice), ...extra };
  return { sent, waits, notices, result: runJob(db, { ...job, profileId }, deps) };
}
const logs = () => db.triageLog.findMany({ orderBy: { createdAt: "asc" } });
const both = async () => {
  await connectKey(db, { key: GEMINI }, accepts);
  await connectKey(db, { key: GROQ }, accepts);
};
const failure = (expected: AiError["failure"]) => (error: unknown) => error instanceof AiError && error.failure === expected;

test("limite por minuto: espera o que o provedor pediu, tenta de novo e não troca à toa", async () => {
  await both();
  let calls = 0;
  const { result, sent, waits } = attempt(() => (++calls === 1 ? minute : geminiReply(GOOD)));
  assert.deepEqual(await result, { ok: true });
  assert.ok(waits.length === 1 && waits[0]! >= 3_000 && waits[0]! < 4_000, String(waits));
  assert.ok(sent.every(isGemini));
  const [log] = await logs();
  assert.deepEqual([log?.status, log?.retries, log?.fallbackFrom], ["ok", 1, null]);
});

test("se persiste, a reserva assume, e o registro diz no lugar de quem e por quê", async () => {
  await both();
  const { result, sent, notices } = attempt((request) => (isGemini(request) ? minute : groqReply()));
  assert.deepEqual(await result, { ok: true });
  assert.deepEqual(sent.map(isGemini), [true, true, false]);
  assert.equal(sent[2]!.url, "https://api.groq.com/openai/v1/chat/completions");
  assert.equal(sent[2]!.headers.get("authorization"), `Bearer ${GROQ}`);
  assert.ok((sent[2]!.body!.max_completion_tokens as number) <= 2_500, "cabe nos 8 mil tokens por minuto da cota grátis");
  assert.match(notices.at(-1) ?? "", /O Google não atendeu\. A Groq assumiu\./);
  assert.deepEqual((await logs()).map(({ provider, status, retries, fallbackFrom, fallbackReason, costMicroUsd }) => [provider, status, retries, fallbackFrom, fallbackReason, costMicroUsd]), [
    ["gemini", "failed", 1, null, null, 0],
    ["groq", "ok", 0, "gemini:gemini-3.5-flash-lite", "rate", 685],
  ]);

  // O próximo anúncio nem bate na porta de quem ainda está de castigo.
  const next = attempt((request) => (isGemini(request) ? minute : groqReply()));
  await next.result;
  assert.deepEqual(next.sent.map(isGemini), [false]);

  const { calls } = await loadHistory(db);
  assert.deepEqual(calls.map(({ covering, retries }) => [covering, retries]), [
    [{ model: "Gemini 3.5 Flash-Lite", reason: "rate" }, 0], [{ model: "Gemini 3.5 Flash-Lite", reason: "rate" }, 0], [null, 1],
  ]);
  const usage = await loadUsage(db, new Date(0));
  assert.deepEqual(usage.map(({ model, calls: total, failed, covered }) => [model, total, failed, covered]), [["GPT-OSS 120B", 2, 0, 2], ["Gemini 3.5 Flash-Lite", 1, 1, 0]]);
});

test("erro 5xx, cota do dia, chave recusada e queda de rede trocam; recusa do texto e teto, não", async () => {
  const day = { status: 429, body: { error: { details: [{ quotaId: "GenerateRequestsPerDayPerProject" }] } } };
  const cases: [Parameters<typeof fakeFetch>[0], string, number][] = [
    [() => ({ status: 503, body: {} }), "provider", 2],
    [() => day, "quota", 1],
    [() => ({ status: 401, body: {} }), "key", 1],
    [() => new TypeError("fetch failed"), "offline", 2],
    [() => Object.assign(new Error("tempo"), { name: "TimeoutError" }), "timeout", 2],
  ];
  for (const [bad, reason, tries] of cases) {
    warmUp();
    await db.triageLog.deleteMany();
    await both(); // chave nova tira o modelo da quarentena
    const { result, sent } = attempt((request) => (isGemini(request) ? bad(request) : groqReply()));
    assert.deepEqual(await result, { ok: true }, reason);
    assert.equal(sent.filter(isGemini).length, tries, reason);
    assert.equal((await logs()).at(-1)?.fallbackReason, reason);
  }

  warmUp();
  await both();
  const refused = attempt((request) => (isGemini(request) ? geminiReply("", "SAFETY") : groqReply()));
  await assert.rejects(refused.result, failure("refusal"));
  assert.ok(refused.sent.every(isGemini));

  await saveCap(db, { cap: "0" });
  const capped = attempt(() => groqReply());
  await assert.rejects(capped.result, failure("cap"));
  assert.equal(capped.sent.length, 0);
});

test("cota do dia: o modelo sai de cena até ela voltar, sem nova tentativa nem linha no registro", async () => {
  const day = { status: 429, body: { error: { details: [{ quotaId: "GenerateRequestsPerDayPerProject" }, { retryDelay: "36s" }] } } };
  await both();
  await attempt((request) => (isGemini(request) ? day : groqReply())).result;
  // Outra máquina, ou o MiraVagas aberto de novo: a memória do processo some, e a quarentena não.
  warmUp();
  for (let i = 0; i < 3; i++) {
    const next = attempt((request) => (isGemini(request) ? day : groqReply()));
    await next.result;
    assert.deepEqual(next.sent.map(isGemini), [false]);
  }
  const all = await logs();
  assert.deepEqual([all.length, all.filter(({ status }) => status === "failed").length, all.at(-1)?.fallbackReason], [5, 1, "quota"]);
  assert.deepEqual(Object.keys((await loadConnections(db)).quarantine), ["gemini:gemini-3.5-flash-lite"]);

  // Todos sem cota: nem chama ninguém, e diz quando o primeiro volta.
  await attempt(() => ({ status: 429, body: { error: { message: "Rate limit reached on tokens per day (TPD). Please try again in 47m12s" } } })).result.catch(() => {});
  const none = attempt(() => groqReply());
  await assert.rejects(none.result, (error) => failure("quota")(error) && /GPT-OSS 120B, em 47/.test((error as Error).message));
  assert.deepEqual([none.sent.length, (await logs()).length], [0, 6]);
  await testConnection(db, "gemini", accepts);
  assert.deepEqual(await attempt(() => geminiReply(GOOD)).result, { ok: true }, "testar a chave dá uma nova chance");

  const noon = Date.UTC(2026, 11, 27, 20); // meio-dia em Los Angeles
  assert.equal(quotaReturns("gemini", 36_000, noon), noon + 12 * 3_600_000);
  assert.equal(quotaReturns("anthropic", undefined, noon), noon + 4 * 3_600_000);
  assert.equal(quotaReturns("groq", 1_000, noon), noon + 5 * 60_000);
});

test("chave em plano gratuito: os tokens contam, o dinheiro não, e o teto gasto não a segura", async () => {
  await both();
  await saveChain(db, "triage", ["groq:openai/gpt-oss-120b"]);
  await saveFree(db, "groq", true);
  await db.triageLog.create({ data: { provider: "openai", model: "x", promptVersion: "1", status: "ok", costMicroUsd: 1_000_000 } });
  assert.deepEqual(await attempt(() => groqReply()).result, { ok: true });
  const log = (await logs()).at(-1);
  assert.deepEqual([log?.tokensIn, log?.tokensOut, log?.costMicroUsd], [1_000, 500, 0]);
  await assert.rejects(attempt(() => openRouterReply("quebrado", { usage: { prompt_tokens: 9, completion_tokens: 9 } })).result, failure("format"));
  assert.deepEqual([(await logs()).at(-1)?.tokensIn, (await logs()).at(-1)?.costMicroUsd], [9, 0]);

  await saveCap(db, { cap: "0" });
  await assert.rejects(attempt(() => groqReply()).result, failure("cap"), "teto zero pausa tudo, inclusive o que é grátis");
  await saveCap(db, { cap: "1" });
  await connectKey(db, { key: "gsk_outra00000000000000000-ZZZZ" }, accepts);
  assert.equal((await loadConnections(db)).keys.groq?.free, undefined, "outra chave pode ser paga");
  await assert.rejects(attempt(() => groqReply()).result, failure("cap"));
  await assert.rejects(saveFree(db, "openai", true), TypeError);
});

test("a reserva pode ser outro modelo da mesma chave, e o limite de um não prende o outro", async () => {
  await connectKey(db, { key: GEMINI }, accepts);
  await saveChain(db, "triage", ["gemini:gemini-helium", "gemini:gemini-3.5-flash-lite"]);
  const isLite = ({ url }: Sent) => url.includes("flash-lite");
  const { result, sent, notices } = attempt((request) => (isLite(request) ? geminiReply(GOOD) : minute));
  assert.deepEqual(await result, { ok: true });
  assert.deepEqual(sent.map(isLite), [false, false, true]);
  assert.ok(sent.every(({ headers }) => headers.get("x-goog-api-key") === GEMINI));
  assert.equal(notices.at(-1), "O Gemini Helium não atendeu. O Gemini 3.5 Flash-Lite assumiu, na mesma chave.");
  assert.equal((await logs()).at(-1)?.fallbackFrom, "gemini:gemini-helium");
});

test("temperatura zero vai para quem aceita; quem recusa recebe o pedido de novo sem ela, uma vez só", async () => {
  await both();
  const cold = (extra: Parameters<typeof attempt>[0]) => {
    const { fetch, sent } = fakeFetch(extra);
    return { sent, result: runJob(db, { ...job, profileId, temperature: 0 }, { fetch, cipherKey }) };
  };
  const gemini = cold(() => geminiReply(GOOD));
  await gemini.result;
  assert.equal((gemini.sent[0]!.body!.generationConfig as { temperature: number }).temperature, 0);

  await saveChain(db, "triage", ["groq:openai/gpt-oss-120b"]);
  const refuses = (request: Sent) => ("temperature" in request.body! ? { status: 400, body: { error: { message: "Unsupported parameter: 'temperature'" } } } : groqReply());
  const first = cold(refuses);
  assert.deepEqual(await first.result, { ok: true });
  assert.deepEqual(first.sent.map(({ body }) => body!.temperature), [0, undefined]);
  const second = cold(refuses);
  await second.result;
  assert.deepEqual(second.sent.map(({ body }) => body!.temperature), [undefined]);
});

test("sem reserva, a paciência é maior; sem ninguém, o erro é o do primeiro", async () => {
  await connectKey(db, { key: GEMINI }, accepts);
  let calls = 0;
  const alone = attempt(() => (++calls < 5 ? minute : geminiReply(GOOD)));
  assert.deepEqual(await alone.result, { ok: true });
  assert.equal(alone.waits.length, 4);

  await connectKey(db, { key: GROQ }, accepts);
  const none = attempt(() => ({ status: 503, body: {} }));
  await assert.rejects(none.result, (error) => failure("provider")(error) && /O Google.*As reservas também não atenderam/.test((error as Error).message));
  assert.ok(resting("groq", "openai/gpt-oss-120b"));
  // Trocar ou testar a chave dá uma nova chance na hora.
  await testConnection(db, "groq", accepts);
  assert.equal(resting("groq", "openai/gpt-oss-120b"), null);
});

test("quem mandou parar não espera a próxima tentativa", async () => {
  await connectKey(db, { key: GEMINI }, accepts);
  const stop = new AbortController();
  const { result, sent } = attempt(() => minute, { signal: stop.signal, sleep: async () => stop.abort() });
  await assert.rejects(result, failure("stopped"));
  assert.equal(sent.length, 1);
});

test("endereço próprio: aceita o que se costuma colar, e a chave só vai com segurança", async () => {
  const save = (input: object, deps = accepts) => connectEndpoint(db, { url: "http://localhost:11434/v1", model: "llama3.2:3b", ...input }, deps);
  const saved = async () => (await loadConnections(db)).keys.custom?.endpoint;
  for (const [typed, url] of [
    ["localhost:11434", "http://localhost:11434/v1"], ["https://ia.example/v1/chat/completions", "https://ia.example/v1"],
    ["https://ia.example/api/openai/", "https://ia.example/api/openai"], ["192.168.0.9:8080/v1", "http://192.168.0.9:8080/v1"],
  ]) {
    await save({ url: typed });
    assert.equal((await saved())?.url, url);
  }
  const wrong = (field: string) => (error: unknown) => error instanceof InvalidInput && field in error.fields;
  for (const url of ["", "http://ia.example/v1", "file:///etc", "https://eu:senha@ia.example"]) await assert.rejects(save({ url }), wrong("url"), url);
  await assert.rejects(save({ model: "" }), wrong("model"));
  await assert.rejects(save({ input: "caro" }), wrong("input"));
  await assert.rejects(save({}, { ...fakeFetch(() => ({ status: 401, body: {} })), cipherKey }), wrong("key"));

  // Mudar só o modelo mantém a chave; mudar o endereço não a leva junto.
  await save({ url: "https://ia.example/v1", key: "segredo-do-gateway", input: "0,33", output: "0,71" });
  const { fetch, sent } = fakeFetch(() => ({ body: {} }));
  await save({ url: "https://ia.example/v1", model: "outro-modelo" }, { fetch, cipherKey });
  await save({ url: "https://outro.example/v1" }, { fetch, cipherKey });
  assert.deepEqual(sent.map(({ headers }) => headers.get("authorization")), ["Bearer segredo-do-gateway", null]);
  assert.ok((await db.setting.findMany()).every(({ value }) => !value.includes("segredo-do-gateway")));
});

test("endereço próprio responde sem saber de esquema, conta como grátis e entra na ordem", async () => {
  await connectKey(db, { key: GEMINI }, accepts);
  await saveChain(db, "triage", ["gemini:gemini-3.5-flash-lite"]);
  await connectEndpoint(db, { url: "localhost:11434", model: "llama3.2:3b" }, accepts);
  assert.deepEqual((await loadChain(db, "triage")).map(codeOf), ["gemini:gemini-3.5-flash-lite", "custom:llama3.2:3b"]);
  await saveChain(db, "triage", ["custom:llama3.2:3b", "gemini:gemini-3.5-flash-lite"]);

  const server = (request: Sent) =>
    request.body?.response_format ? { status: 400, body: { error: "response_format não existe aqui" } } : openRouterReply(`<think>{"ok":false}?</think>Claro: ${GOOD}`, { usage: { prompt_tokens: 900, completion_tokens: 80 } });
  const first = attempt(server);
  assert.deepEqual(await first.result, { ok: true });
  assert.equal(first.sent.length, 3);
  assert.equal(first.sent[0]!.url, "http://localhost:11434/v1/chat/completions");
  const second = attempt(server);
  await second.result;
  assert.equal(second.sent.length, 1, "o formato que ele aceita só é descoberto uma vez");
  const [log] = await logs();
  assert.deepEqual([log?.provider, log?.model, log?.costMicroUsd, log?.tokensIn], ["custom", "llama3.2:3b", 0, 900]);

  // Trocar de modelo mantém o lugar na ordem.
  await connectEndpoint(db, { url: "localhost:11434", model: "qwen3:8b" }, accepts);
  assert.deepEqual((await loadChain(db, "triage")).map(codeOf), ["custom:qwen3:8b", "gemini:gemini-3.5-flash-lite"]);
  await removeKey(db, "custom");
  assert.deepEqual((await loadChain(db, "triage")).map(codeOf), ["gemini:gemini-3.5-flash-lite"]);
});
