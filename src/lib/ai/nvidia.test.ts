import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import type { Db } from "../db/client.ts";
import { memoryDb } from "../db/testing.ts";
import { InvalidInput } from "../profiles/input.ts";
import { CATALOG, detectProvider } from "./catalog.ts";
import { addTypedModel, codeOf, connectKey, loadChain, loadConnections, saveChain, saveFree, testConnection, type Deps } from "./connections.ts";
import { warmUp } from "./pace.ts";
import { runJob, type Job } from "./run.ts";
import { fakeFetch, openRouterReply, type Sent } from "./testing.ts";

/* Inventada: só o começo imita uma chave da NVIDIA. */
const KEY = "nvapi-teste-000000000000000-K1l2";
const GROQ = "gsk_teste00000000000000000-I9j0";
const cipherKey = Buffer.alloc(32, 3);
const BASE = "https://integrate.api.nvidia.com/v1";
const TYPED = "poolside/laguna-xs-2.1";

/** O que a API real respondeu em 28/12/2026 a uma chave inventada. */
const REFUSED = { status: 403, body: { status: 403, title: "Forbidden", detail: "Authorization failed" } };
/** Pedido sem mensagem, com chave boa. */
const NO_MESSAGES = { status: 400, body: { detail: "messages: at least one message is required" } };
const accepts: Deps = { ...fakeFetch(() => NO_MESSAGES), cipherKey };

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
  maxTokens: 4_000, task: "triage", promptVersion: "teste-1", minTokens: 500, parse: (json) => json,
};
const attempt = (answer: Parameters<typeof fakeFetch>[0]) => {
  const { fetch, sent } = fakeFetch(answer);
  return { sent, result: runJob(db, { ...job, profileId }, { fetch, cipherKey, sleep: async () => {} }) };
};
const chain = async () => (await loadChain(db, "triage")).map(codeOf);
const fails = (field: string, pattern: RegExp) => (error: unknown) => error instanceof InvalidInput && pattern.test(error.fields[field] ?? "");

test("a chave nvapi- é reconhecida, conferida sem gastar e já entra como créditos grátis", async () => {
  assert.equal(detectProvider(KEY), "nvidia");
  const { fetch, sent } = fakeFetch(() => NO_MESSAGES);
  assert.equal(await connectKey(db, { key: KEY, provider: "auto" }, { fetch, cipherKey }), "nvidia");
  assert.deepEqual([sent.length, sent[0]?.url, sent[0]?.body?.messages], [1, `${BASE}/chat/completions`, []]);
  assert.equal(sent[0]?.headers.get("authorization"), `Bearer ${KEY}`);
  const { keys } = await loadConnections(db);
  assert.deepEqual([keys.nvidia?.health, keys.nvidia?.last4, keys.nvidia?.free], ["ok", "K1l2", true]);

  await saveFree(db, "nvidia", false);
  await testConnection(db, "nvidia", accepts);
  assert.equal((await loadConnections(db)).keys.nvidia?.free, undefined, "testar de novo não religa o que a pessoa desligou");
});

test("chave recusada não é guardada; rede fora do ar guarda sem confirmar", async () => {
  await assert.rejects(connectKey(db, { key: KEY }, { ...fakeFetch(() => REFUSED), cipherKey }), fails("key", /A NVIDIA não aceitou a chave/));
  assert.equal((await loadConnections(db)).keys.nvidia, null);
  await connectKey(db, { key: KEY }, { ...fakeFetch(() => new Error("sem rede")), cipherKey });
  assert.equal((await loadConnections(db)).keys.nvidia?.health, "unconfirmed");
});

test("responde no formato da OpenAI, sem custo, e o modelo que não sabe de esquema recebe o pedido de outro jeito", async () => {
  await connectKey(db, { key: KEY }, accepts);
  const answer = openRouterReply('<think>hum</think>{"ok":true}', { usage: { prompt_tokens: 900, completion_tokens: 80 } });
  const picky = attempt(({ body }: Sent) => ((body?.response_format as { type?: string } | undefined)?.type === "json_schema" ? { status: 400, body: { detail: "response_format" } } : answer));
  assert.deepEqual(await picky.result, { ok: true });
  assert.deepEqual(picky.sent.map(({ url, body }) => [url, body?.model, (body?.response_format as { type?: string }).type]), [
    [`${BASE}/chat/completions`, CATALOG.nvidia.suggested.triage, "json_schema"], [`${BASE}/chat/completions`, CATALOG.nvidia.suggested.triage, "json_object"],
  ]);
  const log = await db.triageLog.findFirstOrThrow({ where: { status: "ok" } });
  assert.deepEqual([log.provider, log.tokensIn, log.tokensOut, log.costMicroUsd], ["nvidia", 900, 80, 0]);
});

test("um modelo digitado entra no fim da ordem se a NVIDIA o oferece", async () => {
  const list: Deps = { ...fakeFetch(() => ({ body: { data: [{ id: TYPED }, { id: "qwen/qwen4-35b-a3b" }, null] } })), cipherKey };
  await connectKey(db, { key: GROQ }, { ...fakeFetch(() => ({ body: { data: [] } })), cipherKey });
  await assert.rejects(saveChain(db, "triage", [`nvidia:${TYPED}`]), TypeError, "sem chave da NVIDIA não há modelo dela");
  await connectKey(db, { key: KEY }, accepts);

  await addTypedModel(db, "triage", { model: ` ${TYPED} ` }, list);
  assert.deepEqual(await chain(), ["groq:openai/gpt-oss-120b", "nvidia:qwen/qwen4-35b-a3b", `nvidia:${TYPED}`]);
  await assert.rejects(addTypedModel(db, "triage", { model: TYPED }, list), fails("model", /já está/));
  await assert.rejects(addTypedModel(db, "triage", { model: "acme/nao-existe" }, list), fails("model", /não oferece/));
  await assert.rejects(addTypedModel(db, "triage", { model: "com espaço" }, list), fails("model", /sem espaços/));
  await assert.rejects(addTypedModel(db, "triage", { model: "acme/x" }, { ...fakeFetch(() => new Error("sem rede")), cipherKey }), fails("model", /Não deu para conferir/));

  await saveChain(db, "triage", [`nvidia:${TYPED}`, "groq:openai/gpt-oss-120b"]);
  const { sent, result } = attempt(() => openRouterReply('{"ok":true}'));
  await result;
  assert.equal(sent[0]?.body?.model, TYPED);
  await assert.rejects(saveChain(db, "triage", ["groq:inventado/x"]), TypeError, "nos outros provedores só vale o catálogo, que tem o preço");
});
