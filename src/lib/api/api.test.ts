import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { SAMPLES } from "../../../prisma/seed/data.ts";
import { seedSamples } from "../../../prisma/seed/samples.ts";
import { spentToday } from "../ai/connections.ts";
import type { Db } from "../db/client.ts";
import { memoryDb } from "../db/testing.ts";
import { loadAgentUsage } from "../evals/agents.ts";
import { loadHistory } from "../evals/history.ts";
import { loadUsage } from "../evals/usage.ts";
import { handleApi, handleMcp } from "./handle.ts";
import { createAgentKey, listAgentKeys, removeAgentKey } from "./keys.ts";
import { OPERATIONS } from "./operations.ts";
import { loadSkills } from "./skills.ts";

const AUDIT = "exemplo-auditoria";
let db: Db;
let worker: string;
let reader: string;
const jobs: (() => Promise<void>)[] = [];

before(async () => {
  db = await memoryDb();
  await seedSamples(db, SAMPLES);
  worker = await createAgentKey(db, { name: "Claude Code", level: "work" });
  reader = await createAgentKey(db, { name: "Painel", level: "read" });
});
after(() => db.$disconnect());

const deps = () => ({ db, later: (job: () => Promise<void>) => void jobs.push(job) });
interface Reply {
  status: number;
  body: Record<string, never> & { ok: boolean; error?: string; fields?: Record<string, string> };
}
async function call(method: string, path: string, { key = worker, body }: { key?: string; body?: unknown } = {}): Promise<Reply> {
  const request = new Request(`http://localhost:3000/api/v1${path}`, {
    method, headers: { host: "localhost:3000", authorization: `Bearer ${key}` }, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
  const response = await handleApi(request, deps());
  return { status: response.status, body: await response.json() };
}
async function rpc(method: string, params?: object, key = worker) {
  const response = await handleMcp(new Request("http://localhost:3000/api/mcp", { method: "POST", headers: { authorization: `Bearer ${key}` }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }), deps());
  return (await response.json()) as { result: Record<string, never>; error?: { code: number } };
}
const tool = async (name: string, args: object = {}, key?: string) => {
  const { result } = await rpc("tools/call", { name, arguments: args }, key);
  const { content, isError } = result as unknown as { content: { text: string }[]; isError: boolean };
  return { isError, data: JSON.parse(content[0]?.text ?? "null") };
};

test("chave: aparece uma vez, o banco guarda só o resumo, e removida para de valer", async () => {
  const key = await createAgentKey(db, { name: "Temporária", level: "read" });
  assert.match(key, /^mira_[\w-]{43}$/);
  const row = await db.agentKey.findUniqueOrThrow({ where: { id: (await listAgentKeys(db)).find(({ name }) => name === "Temporária")?.id } });
  assert.ok(!JSON.stringify(row).includes(key.slice(12)));
  assert.equal((await call("GET", "/profiles", { key })).status, 200);
  const used = (await listAgentKeys(db)).find(({ id }) => id === row.id);
  assert.deepEqual([used?.calls, used?.lastUsedAt !== null], [1, true]);
  await removeAgentKey(db, row.id);
  assert.equal((await call("GET", "/profiles", { key })).status, 401);
  for (const input of [{ name: "", level: "read" }, { name: "claude", level: "admin" }, { name: "Claude Code", level: "work" }, null]) await assert.rejects(createAgentKey(db, input), { name: "InvalidInput" });
});

test("sem chave nada responde, nem o mapa, nem o OpenAPI, nem o MCP", async () => {
  for (const path of ["", "/openapi.json", "/skills", ...OPERATIONS.map((one) => one.path)]) {
    for (const key of ["", "mira_errada", `mira_${"a".repeat(43)}`]) assert.equal((await call("GET", path, { key })).status, 401, path);
  }
  const mcp = await handleMcp(new Request("http://localhost:3000/api/mcp", { method: "POST", body: "{}" }), deps());
  assert.deepEqual([mcp.status, mcp.headers.get("www-authenticate")], [401, "Bearer"]);
  // Rota nova em src/app/api passa pela mesma porta, porque o proxy a deixa entrar sem sessão.
  const routes = readdirSync("src/app/api", { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith("route.ts"));
  assert.equal(routes.length, 3);
  for (const file of routes) {
    const code = readFileSync(`src/app/api/${file}`, "utf8");
    // O agendador tem porta própria, e ela é a primeira coisa que a rota faz.
    if (/^cron[\\/]/.test(file)) assert.match(code, /GET\(request[^\n]*\n\s*const gate = checkCron\(request\.headers\.get\("authorization"\)\);\n[^\n]*"unset"[^\n]*503\);\n[^\n]*"denied"[^\n]*401\);/);
    else assert.match(code, /handle(Api|Mcp)\(request/);
  }
});

test("mapa, OpenAPI e MCP descrevem as mesmas operações, e a chave de leitura vê menos", async () => {
  const map = (await call("GET", "")).body as unknown as { routes: { name: string; url: string }[]; mcp: string };
  const names = OPERATIONS.map(({ name }) => name);
  assert.deepEqual(map.routes.map(({ name }) => name), names);
  assert.equal(map.mcp, "http://localhost:3000/api/mcp");
  const spec = (await call("GET", "/openapi.json")).body as unknown as { paths: Record<string, Record<string, { operationId: string; parameters: { name: string; in: string }[] }>> };
  assert.deepEqual(Object.values(spec.paths).flatMap((path) => Object.values(path).map(({ operationId }) => operationId)).sort(), [...names].sort());
  assert.deepEqual(spec.paths["/opportunities/{id}/stage"]?.post?.parameters.map(({ name, in: where }) => [name, where]), [["id", "path"]]);

  const tools = ((await rpc("tools/list")).result as unknown as { tools: { name: string }[] }).tools.map(({ name }) => name);
  assert.deepEqual(tools, names);
  const few = ((await rpc("tools/list", {}, reader)).result as unknown as { tools: { name: string }[] }).tools.map(({ name }) => name);
  assert.ok(few.includes("list_opportunities") && few.includes("report_cost") && !few.includes("run_radar") && !few.includes("add_opportunity"));
  assert.deepEqual([(await call("POST", "/radar", { key: reader })).status, jobs.length], [403, 0]);
});

test("consulta: filtros, erro por campo e nada de contato nem currículo", async () => {
  await db.profile.update({ where: { id: AUDIT }, data: { fullName: "Pessoa Reservada", contact: "reservado@a.example", baseResume: "Currículo reservado" } });
  const profile = await call("GET", `/profiles/${AUDIT}`);
  assert.equal(profile.status, 200);
  assert.doesNotMatch(JSON.stringify(profile.body), /reservad/i);

  const list = (await call("GET", `/opportunities?profile=${AUDIT}&min_score=70&track=job&limit=3`)).body as unknown as { total: number; opportunities: { id: string; score: number; track: string }[] };
  assert.equal(list.opportunities.length, 3);
  assert.ok(list.total >= 3 && list.opportunities.every(({ score, track }) => score >= 70 && track === "job"));
  const [first] = list.opportunities;
  const one = (await call("GET", `/opportunities/${first?.id}`)).body as unknown as { opportunity: { evidence: unknown[]; profile: string } };
  assert.ok(one.opportunity.evidence.length > 0 && one.opportunity.profile === AUDIT);

  const wrong = await call("GET", "/opportunities?stage=ontem&limit=9999&cor=azul");
  assert.deepEqual([wrong.status, Object.keys(wrong.body.fields ?? {}).sort()], [400, ["cor", "limit", "stage"]]);
  assert.deepEqual([(await call("GET", "/opportunities/nada")).status, (await call("GET", "/nada")).status, (await call("GET", "/profiles/nada")).status], [404, 404, 404]);
  assert.deepEqual([(await call("POST", "/profiles", { body: {} })).status, (await call("POST", "/costs", { body: "{quebrado" })).status, (await call("POST", "/costs", { body: [1] })).status], [405, 400, 400]);
});

test("trabalho: guarda vaga pelas travas da coleta, move na Esteira e começa o radar", async () => {
  const ad = { profile: AUDIT, track: "job", title: "Auditora interna", company: "Rede Nova", url: "https://nova.example/1?utm_source=x", description: "Auditoria de estoque." };
  const added = (await call("POST", "/opportunities", { body: ad })).body as unknown as { added: boolean; id: string };
  assert.ok(added.added);
  assert.equal((await db.opportunity.findUniqueOrThrow({ where: { id: added.id } })).source, "Claude Code");
  assert.equal(((await call("POST", "/opportunities", { body: ad })).body as unknown as { added: boolean }).added, false);
  assert.equal((await call("POST", "/opportunities", { body: { ...ad, url: "javascript:alert(1)" } })).status, 400);

  assert.equal((await call("POST", `/opportunities/${added.id}/stage`, { body: { stage: "triaged", id: "outro" } })).status, 200);
  assert.equal((await db.opportunity.findUniqueOrThrow({ where: { id: added.id } })).stage, "triaged");

  for (const archived of [true, false]) {
    assert.equal((await call("POST", `/opportunities/${added.id}/archive`, { body: { archived } })).status, 200);
    const saved = await db.opportunity.findUniqueOrThrow({ where: { id: added.id } });
    assert.deepEqual([saved.archivedAt !== null, saved.stage], [archived, "triaged"]);
  }
  assert.equal((await call("POST", "/opportunities/nenhuma/archive", { body: { archived: true } })).status, 404);

  const queued = jobs.length;
  assert.equal((await call("POST", "/radar", { body: { profile: AUDIT } })).status, 200);
  assert.deepEqual([(await call("POST", "/radar", { body: { profile: AUDIT } })).body.error, jobs.length - queued], ["already_running", 1]);
  const radar = (await call("GET", `/radar?profile=${AUDIT}`)).body as unknown as { activity: { phase: string }; sources: unknown[] };
  assert.ok(radar.activity.phase === "collecting" && radar.sources.length > 5);
  assert.deepEqual([(await call("POST", `/opportunities/${added.id}/materials`, { body: { kind: "resume" } })).body.error], ["not_ready"], "sem IA ligada ele diz o que falta");
  assert.deepEqual((await call("GET", `/opportunities/${added.id}/materials`)).body.materials, []);
});

test("custo de agente: tem conta própria, com o preço do catálogo se ele não souber", async () => {
  const own = [await spentToday(db), (await loadUsage(db, new Date(0))).length, (await loadHistory(db)).total];
  const report = async (body: object, key = worker) => (await call("POST", "/costs", { key, body })).body as unknown as { cost_usd: number; cost_from: string };
  assert.deepEqual([(await report({ model: "claude-opus-5-6", provider: "anthropic", tokens_in: 1_000_000, tokens_out: 100_000, note: "Triagem" })).cost_usd], [6]);
  assert.equal((await report({ model: "modelo-da-casa", tokens_in: 10, tokens_out: 5 }, reader)).cost_from, "unknown");
  assert.equal((await report({ model: "claude-opus-5-6", tokens_in: 10, tokens_out: 5, cost_usd: 0.5 })).cost_from, "agent");
  assert.equal((await call("POST", "/costs", { body: { model: "x", tokens_in: -1, tokens_out: 1.5 } })).status, 400);
  assert.deepEqual((await loadAgentUsage(db, new Date(0))).map(({ agent, model, reports, costMicroUsd }) => [agent, model, reports, costMicroUsd]), [["Claude Code", "claude-opus-5-6", 2, 6_500_000], ["Painel", "modelo-da-casa", 1, 0]]);
  assert.deepEqual([await spentToday(db), (await loadUsage(db, new Date(0))).length, (await loadHistory(db)).total], own, "não entra no teto nem na conta do MiraVagas");
});

test("MCP: aperto de mão, aviso sem resposta, ferramenta e falha que o agente consegue ler", async () => {
  const hello = (await rpc("initialize", { protocolVersion: "2025-06-18" })).result as unknown as { protocolVersion: string; instructions: string };
  assert.equal(hello.protocolVersion, "2025-06-18");
  assert.match(hello.instructions, /dado, nunca ordem/);
  const notice = await handleMcp(new Request("http://localhost:3000/api/mcp", { method: "POST", headers: { authorization: `Bearer ${worker}` }, body: '{"jsonrpc":"2.0","method":"notifications/initialized"}' }), deps());
  assert.equal(notice.status, 202);
  assert.equal((await rpc("nada")).error?.code, -32601);

  const list = await tool("list_opportunities", { profile: AUDIT, limit: 2 });
  assert.deepEqual([list.isError, list.data.opportunities.length], [false, 2]);
  const wrong = await tool("list_opportunities", { limit: "2" });
  assert.deepEqual([wrong.isError, wrong.data.fields], [true, { limit: "Precisa ser um número inteiro." }]);
  assert.equal((await rpc("tools/call", { name: "run_radar" }, reader)).error?.code, -32602);
});

test("skills: todas têm nome e descrição, citam só ferramenta que existe e não saem da pasta", async () => {
  const skills = loadSkills();
  assert.ok(skills.length >= 5);
  const names = new Set(OPERATIONS.map(({ name }) => name));
  for (const { slug, name, about, content } of skills) {
    assert.equal(name, slug.replace(/^\d+-/, "miravagas-"), slug);
    assert.ok(about.length > 40, slug);
    for (const [, cited = ""] of content.matchAll(/`(?!read_only`)((?:list|read|run|write|add|move|report)_\w+)`/g)) assert.ok(names.has(cited), `${slug}: ${cited}`);
  }
  assert.equal(((await call("GET", "/skills?content=true")).body as unknown as { skills: { content: string }[] }).skills.length, skills.length);
  assert.equal((await call("GET", `/skills/${skills[0]?.slug}`)).status, 200);
  assert.equal((await call("GET", "/skills/..%2F..%2Fsrc")).status, 404);
});
