import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import type { NormalizedOpportunity, Order } from "../../../services/collectors/types.ts";
import type { Db } from "../db/client.ts";
import { memoryDb } from "../db/testing.ts";
import { saveBlocklist } from "../opportunities/blocklist.ts";
import { learn } from "../opportunities/learning.ts";
import { createProfile, saveSection } from "../profiles/profiles.ts";
import { hasRedditAccess, loadRedditAccess, removeRedditAccess, saveRedditAccess } from "./access.ts";
import { collect, INTERRUPTED, NothingToSearch } from "./collect.ts";
import { collectInProcess, type Report } from "./spawn.ts";
import { loadSources } from "./status.ts";

const KEY = Buffer.alloc(32, 7);
const NOW = new Date("2026-12-27T15:00:00Z");
const DAY = 86_400_000;
let db: Db;

before(async () => {
  db = await memoryDb();
});
after(() => db.$disconnect());

let count = 0;
const ad = (extra: Partial<NormalizedOpportunity> = {}): NormalizedOpportunity => {
  const n = ++count;
  return {
    track: "job", title: `Analista ${n}`, company: `Empresa ${n}`, url: `https://a.example/${n}`, publishedAt: new Date(NOW.getTime() - n * 60_000).toISOString(), deadline: null,
    description: `Texto do anúncio ${n}`, place: "Niterói, RJ", workMode: "hybrid", regime: "employee", engagement: null, region: null, pay: null, ...extra,
  };
};
const report = (ads: NormalizedOpportunity[], extra: Partial<Report> = {}): Report => ({ ads, seen: ads.length, error: null, missing: null, ...extra });

async function newProfile(name: string, focus = "job") {
  const id = await createProfile(db, { name, focus });
  await saveSection(db, id, "search", { searchQueries: "Analista de RH" });
  return id;
}

/** Cada fonte devolve o que o mapa diz; o resto vem vazio. */
const collectWith = (profileId: string, sources: Record<string, Report | Error>, orders: Order[] = []) =>
  collect(db, profileId, {
    now: () => NOW,
    cipherKey: KEY,
    collect: async (order) => {
      orders.push(order);
      const answer = sources[order.source] ?? report([]);
      if (answer instanceof Error) throw answer;
      return answer;
    },
  });
const titles = async (profileId: string) => (await db.opportunity.findMany({ where: { profileId }, orderBy: { publishedAt: "desc" } })).map(({ title }) => title);
const runOf = (profileId: string, collector: string) => db.collectorRun.findFirstOrThrow({ where: { profileId, collector }, orderBy: { startedAt: "desc" } });

const script = (name: string) => fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));
const order: Order = { source: "gupy", access: null, search: { tracks: ["job"], queries: ["x"], skills: [], regimes: [], workModes: [], location: null, maxAgeDays: 30, refusals: { terms: [], levels: [], places: [], floors: [] }, known: [] } };

test("processo que trava é encerrado, o que já veio fica, e ele nunca vê o segredo do MiraVagas", async () => {
  process.env.MIRA_SECRET = "nao-pode-vazar";
  const stuck = await collectInProcess(order, { script: script("trava.ts"), timeout: 2_500 });
  assert.deepEqual([stuck.ads.map(({ title }) => title), stuck.seen, stuck.error], [["Anúncio 1", "Anúncio 2"], 2, null]);
  assert.match(stuck.missing ?? "", /tempo acabou/);
  assert.equal((stuck.ads[0] as unknown as { secret: string | null }).secret, null);
  delete process.env.MIRA_SECRET;

  const crashed = await collectInProcess(order, { script: script("cai.ts") });
  assert.deepEqual(crashed, { ads: [], seen: 0, error: "O leitor desta fonte parou no meio.", missing: null });
});

test("o coletor de verdade abre, e pedido inválido vira falha da fonte", async () => {
  // Uma fonte que não existe: ele responde sem tocar na rede.
  const real = await collectInProcess({ ...order, source: "inexistente" as Order["source"] });
  assert.deepEqual(real.ads, []);
  assert.ok(real.error);
});

test("uma fonte que falha não derruba as outras, e o histórico conta cada caso", async () => {
  const id = await newProfile("Falhas");
  const summary = await collectWith(id, {
    gupy: report([ad(), ad()], { seen: 40 }),
    vagas: report([], { error: "A fonte está fora do ar (HTTP 503)." }),
    riovagas: report([ad()], { missing: "O tempo acabou antes de ler tudo." }),
    remotive: new Error("defeito"),
  });
  assert.deepEqual(summary, { sources: 9, failed: 2, inserted: 3 });
  const seen = async (collector: string) => {
    const run = await runOf(id, collector);
    return [run.status, run.found, run.inserted, run.error];
  };
  assert.deepEqual(await seen("gupy"), ["ok", 40, 2, null]);
  assert.deepEqual(await seen("vagas"), ["failed", 0, 0, "A fonte está fora do ar (HTTP 503)."]);
  assert.deepEqual(await seen("riovagas"), ["ok", 1, 1, "O tempo acabou antes de ler tudo."]);
  assert.equal((await seen("remotive"))[0], "failed");
  assert.equal(await db.collectorRun.count({ where: { profileId: id, collector: "reddit" } }), 0, "fonte de freela não roda em perfil de vaga");
  assert.equal(await db.triageLog.count(), 0, "coleta não usa LLM");
});

test("o mesmo anúncio entra uma vez: endereço, empresa e título, ou texto igual sem empresa", async () => {
  const id = await newProfile("Repetidos");
  const first = ad({ title: "Analista de RH", company: "Rede Aurora Ltda" });
  const anonymous = ad({ title: "Auxiliar de DP", company: null, description: "Restaurante contrata" });
  await collectWith(id, {
    gupy: report([first, { ...first, url: `${first.url}?utm_source=x` }]),
    vagas: report([ad({ title: "ANALISTA DE RH", company: "Rede Aurora Ltda" }), anonymous, { ...anonymous, url: "https://a.example/copia" }]),
  });
  assert.deepEqual((await titles(id)).sort(), ["Analista de RH", "Auxiliar de DP"]);

  const orders: Order[] = [];
  await collectWith(id, { gupy: report([first]), vagas: report([{ ...anonymous, url: "https://a.example/copia-2" }]) }, orders);
  assert.equal((await titles(id)).length, 2);
  assert.ok(orders[0]?.search.known.includes(first.url), "o coletor recebe o que já foi lido");
});

test("a fonte repetiu o anúncio no mesmo dia: entra um só, nesta coleta e na próxima", async () => {
  const id = await newProfile("Mesmo dia");
  const pay = { cents: 189_400, currency: "BRL" as const, period: "month" as const };
  const twin = (n: number, extra = {}) => ad({ title: "Auxiliar, Restaurante", company: null, url: `https://a.example/gemeo-${n}`, description: `Texto um pouco diferente ${n}`, pay, publishedAt: NOW.toISOString(), ...extra });
  await collectWith(id, { riovagas: report([twin(1), twin(2), twin(3, { pay: { ...pay, cents: 200_000 } }), twin(4, { publishedAt: new Date(NOW.getTime() - 2 * DAY).toISOString() })]) });
  assert.equal((await titles(id)).length, 3);
  await collectWith(id, { riovagas: report([twin(5)]), vagas: report([twin(6)]) });
  assert.equal((await titles(id)).length, 4, "outra fonte pode ser outro anunciante");
});

test("a regra do 👎 e a idade máxima vão para o coletor, e o que cai nela não é guardado", async () => {
  const id = await newProfile("Aprende");
  await collectWith(id, { gupy: report([ad({ title: "Auxiliar Administrativo" })]) });
  const taught = await db.opportunity.findFirstOrThrow({ where: { profileId: id } });
  await learn(db, taught.id, { terms: "auxiliar administrativo" });
  await saveSection(db, id, "search", { searchQueries: "Analista de RH", maxAge: "d7" });
  const orders: Order[] = [];
  await collectWith(id, { gupy: report([ad({ title: "Auxiliar Administrativa" }), ad({ title: "Analista de RH" })]) }, orders);
  assert.deepEqual([orders[0]?.search.refusals.terms, orders[0]?.search.maxAgeDays], [["auxiliar administrativo"], 7]);
  assert.deepEqual((await titles(id)).sort(), ["Analista de RH", "Auxiliar Administrativo"]);
});

test("lista negra e a trava de 90 dias por empresa", async () => {
  const id = await newProfile("Travas");
  const sent = (company: string, days: number, stage: "sent" | "dismissed" = "sent") =>
    db.opportunity.create({ data: { profileId: id, track: "job", title: "Antiga", company, source: "Gupy", dedupeHash: company, publishedAt: NOW, stage, stageChangedAt: new Date(NOW.getTime() - days * DAY) } });
  await sent("Banco Serra S.A.", 89);
  await sent("Porto Raso", 91);
  await sent("Lume Varejo", 1, "dismissed");
  await saveBlocklist(db, { blocklist: "Âncora Seguros\nspam.example" });
  await collectWith(id, { gupy: report([
    ad({ title: "Travada", company: "BANCO SERRA" }), ad({ title: "Liberada", company: "Porto Raso" }), ad({ title: "Só descartada antes", company: "Lume Varejo" }),
    ad({ title: "Bloqueada", company: "Ancora Seguros Ltda" }), ad({ title: "Domínio", url: "https://vagas.spam.example/1" }),
  ]) });
  await saveBlocklist(db, { blocklist: "" });
  assert.deepEqual((await titles(id)).filter((title) => title !== "Antiga"), ["Liberada", "Só descartada antes"]);
});

test("uma empresa não toma o dia, e cada fonte traz só as 30 mais novas", async () => {
  const id = await newProfile("Limites");
  await collectWith(id, { gupy: report(Array.from({ length: 5 }, () => ad({ company: "Consultoria Trilho" }))), vagas: report(Array.from({ length: 40 }, () => ad())) });
  assert.equal(await db.opportunity.count({ where: { profileId: id, company: "Consultoria Trilho" } }), 3);
  assert.equal(await db.opportunity.count({ where: { profileId: id, source: "Vagas.com" } }), 30);
});

test("o foco escolhe as fontes, e o estado também", async () => {
  const asked = async (id: string) => {
    const orders: Order[] = [];
    await collectWith(id, {}, orders);
    return orders.map(({ source }) => source).sort();
  };
  const gig = await newProfile("Só freela", "gig");
  assert.deepEqual(await asked(gig), ["freelas99", "hackernews", "himalayas", "reddit", "remoteok", "remotive", "weworkremotely"]);

  const job = await newProfile("Só vaga");
  await saveSection(db, job, "terms", { defaultCurrency: "BRL", salaryCurrency: "BRL", location: "Curitiba, PR" });
  assert.ok(!(await asked(job)).includes("riovagas"));
  const idle = Object.fromEntries((await loadSources(db, { id: job, focus: "job" }, NOW)).map(({ id, idle: why }) => [id, why]));
  assert.deepEqual([idle.riovagas, idle.gupy, idle.reddit], ["state", null, undefined]);
});

test("o acesso da Reddit fica cifrado e só vai para ela", async () => {
  await assert.rejects(saveRedditAccess(db, { id: "x", secret: "" }), { name: "InvalidInput" });
  await saveRedditAccess(db, { id: "abcdefghijklmn", secret: "segredo-da-pessoa-123" }, { cipherKey: KEY, fetch: async () => Response.json({ access_token: "t" }) });
  await assert.rejects(saveRedditAccess(db, { id: "abcdefghijklmn", secret: "segredo-trocado-99" }, { cipherKey: KEY, fetch: async () => new Response("", { status: 401 }) }), { name: "InvalidInput" });
  const row = await db.setting.findFirstOrThrow({ where: { key: { contains: "reddit" } } });
  assert.ok(row.encrypted && !row.value.includes("segredo"));
  assert.deepEqual(await loadRedditAccess(db, KEY), { id: "abcdefghijklmn", secret: "segredo-da-pessoa-123" });
  assert.equal(await loadRedditAccess(db, Buffer.alloc(32, 1)), null, "outra chave de cifra não abre");

  const orders: Order[] = [];
  await collectWith(await newProfile("Acesso", "gig"), {}, orders);
  assert.deepEqual(orders.filter(({ access }) => access !== null).map(({ source }) => source), ["reddit"]);
  await removeRedditAccess(db);
  assert.equal(await hasRedditAccess(db), false);
});

test("perfil sem busca usa o nome; sem nome nem habilidade, diz o que falta", async () => {
  const orders: Order[] = [];
  await collectWith(await createProfile(db, { name: "Enfermagem" }), {}, orders);
  assert.deepEqual(orders[0]?.search.queries, ["Enfermagem"]);
  const { id } = await db.profile.create({ data: { name: "Currículo importado" } });
  await assert.rejects(collectWith(id, {}), NothingToSearch);
  await db.profile.update({ where: { id }, data: { skills: ["Excel", "SAP"] } });
  await collectWith(id, {}, orders);
  assert.deepEqual(orders.at(-1)?.search.queries, ["Excel", "SAP"]);
});

test("Fontes: 24 horas, a última execução e a que ficou aberta", async () => {
  const id = await newProfile("Faixas");
  const run = (collector: string, hours: number, status: "ok" | "failed" | "running", error: string | null = null) =>
    db.collectorRun.create({ data: { profileId: id, collector, source: collector, status, startedAt: new Date(NOW.getTime() - hours * 3_600_000), finishedAt: status === "running" ? null : NOW, error } });
  await run("gupy", 2, "ok");
  await run("gupy", 20, "failed", "Caiu.");
  await run("gupy", 25, "ok");
  await run("vagas", 40, "ok");
  await run("remotive", 1, "running");
  const load = async () => Object.fromEntries((await loadSources(db, { id, focus: "job" }, NOW)).map((source) => [source.id, source]));
  const sources = await load();
  assert.deepEqual(sources.gupy?.runs.map(({ status, problem }) => [status, problem]), [["ok", null], ["failed", "Caiu."]]);
  assert.deepEqual([sources.vagas?.runs.length, sources.vagas?.last?.status], [0, "ok"]);
  assert.deepEqual([sources.remotive?.runs[0]?.status, sources.remotive?.runs[0]?.problem], ["failed", INTERRUPTED]);
  await collectWith(id, {});
  assert.equal(await db.collectorRun.count({ where: { profileId: id, status: "running" } }), 0);
});
