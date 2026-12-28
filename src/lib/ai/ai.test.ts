import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { after, before, beforeEach, test } from "node:test";
import type { Db } from "../db/client.ts";
import { memoryDb } from "../db/testing.ts";
import { InvalidInput } from "../profiles/input.ts";
import { CATALOG, detectProvider, findModel, PROVIDERS, TASKS, type Provider } from "./catalog.ts";
import { codeOf, connectKey, loadChain, loadConnections, removeKey, saveCap, saveChain, spentToday, testConnection, type Deps } from "./connections.ts";
import { AiError } from "./errors.ts";
import { warmUp } from "./pace.ts";
import { ask, type Question } from "./providers.ts";
import { runJob, type Job } from "./run.ts";
import { claudeReply, fakeFetch, geminiReply, gptReply, openRouterReply } from "./testing.ts";

/* Chaves inventadas: só o começo imita o formato de cada provedor. */
const KEYS: Record<Provider, string> = {
  anthropic: "sk-ant-teste-000000000000-A1b2",
  openai: "sk-teste-0000000000000000-C3d4",
  gemini: "AIzaTeste00000000000000000-E5f6",
  openrouter: "sk-or-teste-00000000000000-G7h8",
  groq: "gsk_teste00000000000000000-I9j0",
  nvidia: "nvapi-teste-000000000000000-K1l2",
  custom: "qualquer-coisa",
};
const cipherKey = randomBytes(32);
const accepts: Deps = { ...fakeFetch(() => ({ body: { data: [] } })), cipherKey };

let db: Db;
let profileId: string;
before(async () => {
  db = await memoryDb();
});
beforeEach(async () => {
  warmUp();
  await db.setting.deleteMany();
  await db.triageLog.deleteMany();
  await db.profile.deleteMany();
  profileId = (await db.profile.create({ data: { name: "Teste" } })).id;
});
after(() => db.$disconnect());

const QUESTION: Question = {
  system: "Leia.",
  user: "Texto",
  schema: { name: "resposta", schema: { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"], additionalProperties: false } },
  maxTokens: 8_000,
};
const job = (extra: Partial<Job<unknown>> = {}): Job<unknown> => ({
  ...QUESTION, task: "extraction", profileId, promptVersion: "teste-1", minTokens: 1_000, parse: (json) => json, ...extra,
});

const askWith = (provider: Provider, reply: Parameters<typeof fakeFetch>[0]) => {
  const model = findModel(provider, CATALOG[provider].suggested.extraction);
  assert.ok(model);
  const { fetch, sent } = fakeFetch(reply);
  return { sent, answer: ask(provider, model, QUESTION, { key: KEYS[provider], fetch }) };
};
const failure = (expected: AiError["failure"]) => (error: unknown) => error instanceof AiError && error.failure === expected;

test("o catálogo só sugere modelo que existe, e reconhece de quem é cada chave", () => {
  for (const provider of PROVIDERS.filter((provider) => provider !== "custom")) {
    for (const task of TASKS) assert.ok(findModel(provider, CATALOG[provider].suggested[task]), `${provider} ${task}`);
    assert.equal(detectProvider(KEYS[provider]), provider);
  }
  assert.equal(detectProvider("AQ.Teste0000000000000000000"), "gemini");
  assert.equal(detectProvider("xai-0000000000000000000000"), null);
});

test("cada provedor recebe a chave no lugar certo, o esquema e o pedido de não guardar", async () => {
  const good = '{"ok":true}';
  const claude = askWith("anthropic", () => claudeReply(good));
  assert.deepEqual(await claude.answer, { json: { ok: true }, tokensIn: 1_000, tokensOut: 500, costMicroUsd: 14_000 });
  const [first] = claude.sent;
  assert.equal(new URL(first!.url).host, "api.anthropic.com");
  assert.equal(first!.headers.get("authorization"), `Bearer ${KEYS.anthropic}`);
  assert.deepEqual([first!.body!.model, first!.body!.fallbacks], ["claude-opus-5-6", "default"]);

  const gpt = askWith("openai", () => gptReply(good));
  assert.deepEqual(await gpt.answer, { json: { ok: true }, tokensIn: 1_000, tokensOut: 500, costMicroUsd: 7_000 });
  assert.equal(gpt.sent[0]!.headers.get("authorization"), `Bearer ${KEYS.openai}`);
  assert.equal(gpt.sent[0]!.body!.store, false);

  // O raciocínio do Gemini vem separado, é cobrado e não faz parte da resposta.
  const gemini = askWith("gemini", () => geminiReply(good));
  assert.deepEqual(await gemini.answer, { json: { ok: true }, tokensIn: 1_000, tokensOut: 500, costMicroUsd: 5_250 });
  assert.equal(gemini.sent[0]!.headers.get("x-goog-api-key"), KEYS.gemini);
  assert.ok(!gemini.sent[0]!.url.includes(KEYS.gemini));
  assert.equal(gemini.sent[0]!.body!.store, false);

  // A OpenRouter informa o custo cobrado, que vale mais que a tabela.
  assert.deepEqual(await askWith("openrouter", () => openRouterReply(good)).answer, {
    json: { ok: true }, tokensIn: 1_000, tokensOut: 500, costMicroUsd: 12_300,
  });
});

test("o Haiku vai sem troca automática de modelo, que ele recusa", async () => {
  const { fetch, sent } = fakeFetch(() => claudeReply('{"ok":true}'));
  await ask("anthropic", findModel("anthropic", "claude-haiku-5-5")!, QUESTION, { key: KEYS.anthropic, fetch });
  assert.equal("fallbacks" in sent[0]!.body!, false);
});

test("quando a Anthropic troca de modelo, cada tentativa conta pelo próprio preço", async () => {
  const usage = { cache_creation_input_tokens: 0, cache_read_input_tokens: 0, cache_creation: null };
  const iterations = [
    { type: "message", model: "claude-opus-5-6", input_tokens: 1_000, output_tokens: 0, ...usage },
    { type: "fallback_message", model: "claude-opus-4-8", input_tokens: 1_000, output_tokens: 500, ...usage },
  ];
  const { answer } = askWith("anthropic", () => claudeReply('{"ok":true}', { iterations, model: "claude-opus-4-8" }));
  assert.deepEqual(await answer, { json: { ok: true }, tokensIn: 2_000, tokensOut: 500, costMicroUsd: 4_000 + 17_500 });
});

test("resposta cortada, recusada ou fora do formato falha, mas o gasto não se perde", async () => {
  const cases: [Provider, Parameters<typeof fakeFetch>[0], AiError["failure"]][] = [
    ["anthropic", () => claudeReply('{"ok":', { stop: "max_tokens" }), "cut"],
    ["anthropic", () => claudeReply("", { stop: "refusal" }), "refusal"],
    ["anthropic", () => claudeReply('{"ok":', { stop: "schema_enforcement_failed" }), "format"],
    ["openai", () => gptReply('{"ok":', { incomplete_details: { reason: "max_output_tokens" } }), "cut"],
    ["openai", () => gptReply("", { output: [{ type: "message", content: [{ type: "refusal", refusal: "não" }] }] }), "refusal"],
    ["gemini", () => geminiReply('{"ok":', "MAX_TOKENS"), "cut"],
    ["gemini", () => geminiReply("", "SPII"), "refusal"],
    ["openrouter", () => openRouterReply("isso não é JSON"), "format"],
  ];
  for (const [provider, reply, expected] of cases) {
    await assert.rejects(askWith(provider, reply).answer, (error) => failure(expected)(error) && ((error as AiError).usage?.costMicroUsd ?? 0) > 0, `${provider} ${expected}`);
  }
});

test("erro do provedor vira frase que a pessoa entende, sem vazar a chave", async () => {
  const cases: [Provider, number, object, AiError["failure"]][] = [
    ["anthropic", 401, { type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } }, "key"],
    ["anthropic", 400, { type: "error", error: { type: "invalid_request_error", message: "Your credit balance is too low" } }, "credit"],
    ["openai", 401, { error: { message: `Incorrect API key provided: ${KEYS.openai}`, code: "invalid_api_key" } }, "key"],
    ["openai", 429, { error: { code: "insufficient_quota" } }, "credit"],
    ["gemini", 400, { error: { code: 400, details: [{ reason: "API_KEY_INVALID" }] } }, "key"],
    ["gemini", 404, { error: { code: 404 } }, "model"],
    // O texto real do Google fala em "billing" também quando o limite é só o do minuto.
    ["gemini", 429, { error: { code: 429, message: "You exceeded your current quota, please check your plan and billing details.", details: [{ quotaId: "GenerateRequestsPerMinutePerProjectPerModel-FreeTier" }] } }, "rate"],
    ["gemini", 429, { error: { code: 429, message: "check your plan and billing details", details: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier" }] } }, "quota"],
    ["groq", 429, { error: { message: "Rate limit reached on tokens per minute (TPM). Please try again in 7.66s.", code: "rate_limit_exceeded" } }, "rate"],
    ["groq", 413, { error: { message: "Request too large" } }, "size"],
    ["openrouter", 402, { error: { code: 402, message: "Insufficient credits" } }, "credit"],
    ["openrouter", 200, { error: { code: 502, message: "upstream" } }, "provider"],
  ];
  for (const [provider, status, body, expected] of cases) {
    await assert.rejects(askWith(provider, () => ({ status, body })).answer, (error) => {
      assert.ok(error instanceof AiError);
      assert.equal(error.failure, expected, `${provider} ${status}`);
      assert.ok(!error.message.includes(KEYS[provider]));
      return true;
    });
  }
  await assert.rejects(askWith("openai", () => new TypeError("fetch failed")).answer, failure("offline"));
});

test("a chave fica cifrada, e a tela só recebe os últimos 4", async () => {
  assert.equal(await connectKey(db, { key: `  ${KEYS.anthropic}\n`, provider: "auto" }, accepts), "anthropic");
  const rows = await db.setting.findMany();
  assert.ok(rows.every(({ value }) => !value.includes(KEYS.anthropic)));
  assert.deepEqual(rows.filter(({ encrypted }) => encrypted).map(({ key }) => key), ["ai.anthropic.key"]);
  const { keys } = await loadConnections(db);
  assert.deepEqual([keys.anthropic?.last4, keys.anthropic?.health, keys.openai], ["A1b2", "ok", null]);
  assert.ok(!JSON.stringify(await loadConnections(db)).includes(KEYS.anthropic));
});

test("chave recusada não entra no lugar da boa; sem internet, entra sem confirmação", async () => {
  await connectKey(db, { key: KEYS.openai }, accepts);
  const refuses: Deps = { ...fakeFetch(() => ({ status: 401, body: {} })), cipherKey };
  await assert.rejects(connectKey(db, { key: "sk-outra-0000000000000000-Z9z9" }, refuses), InvalidInput);
  assert.equal((await loadConnections(db)).keys.openai?.last4, "C3d4");

  await assert.rejects(connectKey(db, { key: "chave com espaço no meio dela" }, accepts), InvalidInput);
  await assert.rejects(connectKey(db, { key: "xai-0000000000000000000000" }, accepts), (error) => error instanceof InvalidInput && "provider" in error.fields);

  const offline: Deps = { ...fakeFetch(() => new TypeError("fetch failed")), cipherKey };
  await connectKey(db, { key: KEYS.gemini }, offline);
  assert.equal((await loadConnections(db)).keys.gemini?.health, "unconfirmed");
  assert.equal(await testConnection(db, "gemini", accepts), null);
  assert.equal((await loadConnections(db)).keys.gemini?.health, "ok");
});

test("chave que não abre mais é dita, e não derruba a tela", async () => {
  await connectKey(db, { key: KEYS.anthropic }, accepts);
  assert.match((await testConnection(db, "anthropic", { ...accepts, cipherKey: randomBytes(32) })) ?? "", /não abre mais/);
  assert.equal((await loadConnections(db)).keys.anthropic?.health, "unreadable");
});

test("uma chave só já basta: o modelo sugerido vale até a pessoa escolher outro", async () => {
  assert.deepEqual(await loadChain(db, "extraction"), []);
  await connectKey(db, { key: KEYS.openai }, accepts);
  const chain = async () => (await loadChain(db, "triage")).map(codeOf);
  assert.deepEqual(await chain(), ["openai:gpt-6-luna"]);
  // A segunda chave já cria a reserva, sem a pessoa configurar nada.
  await connectKey(db, { key: KEYS.anthropic }, accepts);
  assert.deepEqual(await chain(), ["anthropic:claude-haiku-5-5", "openai:gpt-6-luna"]);
  // A escolha de antes da ordem continua valendo como a primeira.
  await db.setting.create({ data: { key: "ai.model.triage", value: "openai:gpt-6.1-terra" } });
  assert.deepEqual(await chain(), ["openai:gpt-6.1-terra", "anthropic:claude-haiku-5-5"]);
  await saveChain(db, "triage", ["anthropic:claude-sonnet-5-6", "openai:gpt-6-luna"]);
  assert.deepEqual(await chain(), ["anthropic:claude-sonnet-5-6", "openai:gpt-6-luna"]);
  // Chave nova entra no fim da ordem que a pessoa montou.
  await connectKey(db, { key: KEYS.groq }, accepts);
  assert.deepEqual(await chain(), ["anthropic:claude-sonnet-5-6", "openai:gpt-6-luna", "groq:openai/gpt-oss-120b"]);
  // Tirar a chave escolhida não para nada: vale a que sobrou.
  await removeKey(db, "anthropic");
  assert.deepEqual(await chain(), ["openai:gpt-6-luna", "groq:openai/gpt-oss-120b"]);
  assert.equal(await db.setting.count({ where: { key: { startsWith: "ai.anthropic" } } }), 0);
  for (const bad of [["anthropic:claude-opus-5-6"], ["openai:modelo-que-nao-existe"], ["openai:gpt-6-luna", "openai:gpt-6-luna"], [], "openai:gpt-6-luna"]) {
    await assert.rejects(saveChain(db, "triage", bad), TypeError);
  }
});

test("toda chamada fica registrada com tokens, custo e tempo", async () => {
  await connectKey(db, { key: KEYS.anthropic }, accepts);
  await runJob(db, job(), { ...fakeFetch(() => claudeReply('{"ok":true}')), cipherKey });
  await assert.rejects(runJob(db, job(), { ...fakeFetch(() => claudeReply('{"ok":', { stop: "max_tokens" })), cipherKey }), failure("cut"));
  await assert.rejects(
    runJob(db, job({ parse: () => { throw new TypeError(); } }), { ...fakeFetch(() => claudeReply('{"ok":true}')), cipherKey }),
    failure("format"),
  );
  const logs = await db.triageLog.findMany({ orderBy: { createdAt: "asc" } });
  assert.deepEqual(logs.map(({ task, status, tokensIn, tokensOut, costMicroUsd }) => [task, status, tokensIn, tokensOut, costMicroUsd]), [
    ["extraction", "ok", 1_000, 500, 14_000],
    ["extraction", "failed", 1_000, 500, 14_000],
    ["extraction", "failed", 1_000, 500, 14_000],
  ]);
  assert.ok(logs.every(({ latencyMs, profileId: id }) => latencyMs !== null && id === profileId));
  assert.equal(await spentToday(db), 42_000);
});

test("uma falha de chave ou de crédito aparece em Conexões", async () => {
  await connectKey(db, { key: KEYS.openai }, accepts);
  const broke: Deps = { ...fakeFetch(() => ({ status: 429, body: { error: { code: "insufficient_quota" } } })), cipherKey };
  await assert.rejects(runJob(db, job(), broke), failure("credit"));
  assert.equal((await loadConnections(db)).keys.openai?.health, "no_credit");
});

test("o teto barra antes de gastar, e a resposta nunca pode custar mais do que sobra", async () => {
  await connectKey(db, { key: KEYS.anthropic }, accepts);
  await saveCap(db, { cap: "0,10" });
  const { fetch, sent } = fakeFetch(() => claudeReply('{"ok":true}'));
  await runJob(db, job({ maxTokens: 32_000 }), { fetch, cipherKey });
  const max = sent[0]!.body!.max_tokens as number;
  assert.ok(max * 20 <= 100_000 && max > 4_000, String(max));

  await db.triageLog.create({ data: { provider: "anthropic", model: "x", promptVersion: "1", status: "ok", costMicroUsd: 80_000 } });
  await assert.rejects(runJob(db, job(), { fetch, cipherKey }), (error) => failure("cap")(error) && /US\$/.test((error as Error).message));
  assert.equal(sent.length, 1);

  // Zero pausa a IA. Gasto de ontem e dado de exemplo não contam.
  await saveCap(db, { cap: "0" });
  await assert.rejects(runJob(db, job(), { fetch, cipherKey }), failure("cap"));
  await db.triageLog.deleteMany();
  await db.triageLog.createMany({
    data: [
      { provider: "anthropic", model: "x", promptVersion: "1", status: "ok", costMicroUsd: 5, createdAt: new Date(Date.now() - 86_400_000) },
      { provider: "exemplo", model: "x", promptVersion: "1", status: "ok", costMicroUsd: 7 },
    ],
  });
  assert.equal(await spentToday(db), 0);
  for (const cap of ["", "abc", "-1", "1000,01"]) await assert.rejects(saveCap(db, { cap }), InvalidInput, cap);
});
