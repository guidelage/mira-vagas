import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import type { Db } from "../db/client.ts";
import { memoryDb } from "../db/testing.ts";
import { InvalidInput } from "../profiles/input.ts";
import { worker } from "./cloudflare.ts";
import { deleteDossier, localPage, publishDossier, pullVisits, takeDownProfile, unpublishDossier } from "./dossier.ts";
import { loadHost, removeHost, saveHost } from "./host.ts";
import { dossierHtml, parseContact, POLICY } from "./page.ts";
import { newSlug, SLUG } from "./slug.ts";
import { ACCOUNT, fakeCloudflare, TOKEN } from "./testing.ts";
import { loadVisits, parseEvent, recordVisit } from "./visits.ts";

const cipherKey = Buffer.alloc(32, 9);
let db: Db;
let profileId: string;
let id: string;
let slug: string;
before(async () => {
  db = await memoryDb();
});
beforeEach(async () => {
  await db.profile.deleteMany();
  await db.setting.deleteMany();
  slug = newSlug("Cobalto Saúde");
  const profile = await db.profile.create({ data: { name: "Finanças", fullName: "Ana Prado", contact: "Niterói | ana@exemplo.com" } });
  profileId = profile.id;
  const opportunity = await db.opportunity.create({ data: { profileId, track: "gig", title: "Fechamento", company: "Cobalto <Saúde>", source: "x", dedupeHash: "x", publishedAt: new Date() } });
  ({ id } = await db.generatedMaterial.create({
    data: { profileId, opportunityId: opportunity.id, kind: "dossier", slug, language: "pt", subject: "Fechar o mês em <b>dia</b>", sentences: [
      { id: "l1", kind: "section", text: "O que entendi", factIds: [], claim: false }, { id: "l2", kind: "text", text: "<script>alert(1)</script>", factIds: [], claim: false },
      { id: "l3", kind: "item", text: "Um", factIds: [], claim: false }, { id: "l4", kind: "item", text: "Dois", factIds: [], claim: false },
    ] },
  }));
});
after(() => db.$disconnect());

const connect = async (options: Parameters<typeof fakeCloudflare>[0] = {}) => {
  const cloud = fakeCloudflare(options);
  const deps = { fetch: cloud.fetch, cipherKey };
  await saveHost(db, { account: ACCOUNT, token: TOKEN }, deps);
  return { ...cloud, deps };
};
const row = () => db.generatedMaterial.findUnique({ where: { id } });
const message = (text: RegExp) => (error: unknown) => error instanceof InvalidInput && text.test(Object.values(error.fields).join());

test("endereço: legível, curto, sorteado", () => {
  for (const name of ["Cobalto Saúde e Serviços Gerais Ltda", "株式会社", "A--B", ""]) {
    const one = newSlug(name);
    assert.ok(SLUG.test(one) && one.length <= 28, one);
    assert.notEqual(one, newSlug(name));
  }
});

test("a página escapa tudo, junta a lista e só fala com quem deve", async () => {
  const html = (await localPage(db, slug))!;
  assert.ok(!html.includes("<script>alert") && !html.includes("<b>dia") && !html.includes("<Saúde>"));
  assert.match(html, /<ul><li>Um<\/li><li>Dois<\/li><\/ul>/);
  assert.match(html, new RegExp(`data-evento="/p/${slug}/evento"`));
  assert.match(html, /href="mailto:ana@exemplo.com" data-alvo="E-mail"/);
  assert.ok(!/https?:\/\/(?!exemplo)/.test(html.replace(/mailto:[^"]*/g, "")), "nada de fora");
  assert.match(POLICY, /default-src 'none'/);
  assert.equal(await localPage(db, "outro-endereco"), null);
  assert.equal(await localPage(db, "../conexoes"), null);
  assert.ok(!dossierHtml({ title: "x", recipient: null, header: { name: "", contact: "" }, lines: [], language: "en" }, null).includes("<script"), "sem contagem, sem código");
  assert.deepEqual(parseContact("javascript:alert(1) | (21) 99999-1234 | linkedin.com/in/ana | Rio").map(({ href }) => href), [null, "tel:21999991234", "https://linkedin.com/in/ana", null]);
});

test("visita: só o formato certo, com limite, e nada sobre quem abriu", async () => {
  const session = "ab".repeat(8);
  assert.deepEqual(parseEvent(JSON.stringify({ s: session, k: "click", t: "E-mail\u0000" })), { session, kind: "click", target: "E-mail" });
  for (const bad of ["", "[]", "{}", JSON.stringify({ s: "x", k: "open" }), JSON.stringify({ s: session, k: "drop" }), JSON.stringify({ s: session, k: "click" }), " ".repeat(500)]) assert.equal(parseEvent(bad), null, bad);
  const open = { session, kind: "open" as const, target: null };
  assert.equal(await recordVisit(db, "nao-existe", open), false);
  for (let i = 0; i < 60; i++) assert.equal(await recordVisit(db, slug, open), true);
  assert.equal(await recordVisit(db, slug, open), false);
  assert.equal(await recordVisit(db, slug, { session: "cd".repeat(8), kind: "click", target: "E-mail" }), true);
  const visits = await loadVisits(db, id);
  assert.deepEqual([visits.opens, visits.clicks], [60, [{ target: "E-mail", total: 1 }]]);
});

test("ligar a Cloudflare: confere antes de guardar e não devolve o token", async () => {
  const { fetch, state } = fakeCloudflare();
  const deps = { fetch, cipherKey };
  await assert.rejects(saveHost(db, { account: "x", token: "y" }, deps), message(/32 letras.*token inteiro/));
  assert.equal(state.calls.length, 0);
  await assert.rejects(saveHost(db, { account: ACCOUNT, token: "a".repeat(40) }, deps), message(/não aceitou este token/));
  await assert.rejects(saveHost(db, { account: "f".repeat(32), token: TOKEN }, deps), message(/não deixa publicar/));
  assert.equal((await loadHost(db, cipherKey)).status, "off");
  await saveHost(db, { account: ACCOUNT, token: TOKEN }, deps);
  assert.deepEqual(await loadHost(db, cipherKey), { status: "on", counts: true, pages: 0 });
  assert.equal((await loadHost(db, Buffer.alloc(32, 1))).status, "locked");
  assert.ok(!JSON.stringify(await db.setting.findMany()).includes(TOKEN));
});

test("publicar, atualizar no mesmo endereço, contar sem repetir e tirar do ar", async () => {
  const { state, deps } = await connect();
  assert.equal(state.projects.size, 0, "nada é criado antes da primeira página");
  await publishDossier(db, id, deps);
  const first = (await row())!;
  assert.match(first.publicUrl!, new RegExp(`^https://${slug}\\.miravagas-dossies-[a-z0-9]{8}\\.pages\\.dev$`));
  assert.deepEqual([first.tracked, first.updatedAt.getTime()], [true, first.publishedAt!.getTime()]);
  const [deployment] = state.deployments;
  assert.match(deployment!.html, /data-evento="\/evento"/);
  assert.match(deployment!.headers, /^\/\*\n {2}Content-Security-Policy: default-src 'none'/);
  assert.match(deployment!.worker!, /name="worker.js"; filename="worker.js"\r\nContent-Type: application\/javascript\+module/);

  await db.generatedMaterial.update({ where: { id }, data: { subject: "Outro título" } });
  await publishDossier(db, id, deps);
  assert.deepEqual([(await row())!.publicUrl, state.projects.size, state.namespaces.size, state.deployments.length], [first.publicUrl, 1, 1, 2]);

  // O código que vai para a Cloudflare, rodando de verdade contra um KV de mentira.
  const [keys] = state.namespaces.values();
  const remote = (await import(`data:text/javascript,${encodeURIComponent(worker(slug))}`)) as { default: { fetch(request: Request, env: object): Promise<Response> } };
  const env = { VISITAS: { put: async (name: string, _: string, { metadata }: { metadata: unknown }) => void keys!.push({ name, metadata }) }, ASSETS: { fetch: async () => new Response("página") } };
  const send = (body: unknown, origin = first.publicUrl!) => remote.default.fetch(new Request(`${first.publicUrl}/evento`, { method: "POST", headers: { origin }, body: JSON.stringify(body) }), env);
  const s = "ab".repeat(8);
  const answers = [send({ s, k: "open" }), send({ s, k: "click", t: "E-mail" }), send({ s: "ef".repeat(8), k: "open" }), send({ s, k: "open" }, "https://outro.example"), send({ s: "?", k: "open" })];
  assert.deepEqual((await Promise.all(answers)).map(({ status }) => status), [204, 204, 204, 403, 400]);
  assert.equal(await (await remote.default.fetch(new Request(first.publicUrl!), env)).text(), "página");

  const now = Date.now();
  await pullVisits(db, id, { ...deps, now });
  await pullVisits(db, id, { ...deps, now: now + 120_000 });
  assert.equal((await loadVisits(db, id)).opens, 2);
  const lists = state.calls.filter((call) => call.endsWith("/keys")).length;
  await pullVisits(db, id, { ...deps, now: now + 121_000 });
  assert.equal(state.calls.filter((call) => call.endsWith("/keys")).length, lists, "no máximo uma busca por minuto");

  await assert.rejects(removeHost(db), message(/uma página no ar/));
  await unpublishDossier(db, id, deps);
  assert.deepEqual([state.deployments.length, (await row())!.publicUrl, (await loadVisits(db, id)).opens], [0, null, 2]);
  await removeHost(db);
  assert.equal((await loadHost(db, cipherKey)).status, "off");
});

test("sem permissão de contagem ou com o código recusado, a página sobe e a tela sabe", async () => {
  for (const options of [{ kv: false }, { workers: false }]) {
    await db.setting.deleteMany();
    const { state, deps } = await connect(options);
    await publishDossier(db, id, deps);
    assert.deepEqual([(await row())!.tracked, state.deployments[0]!.worker], [false, null]);
    await unpublishDossier(db, id, deps);
  }
});

test("apagar tira do ar antes; se a Cloudflare não responde, nada se perde", async () => {
  const { state, deps } = await connect();
  await publishDossier(db, id, deps);
  state.down = true;
  await assert.rejects(deleteDossier(db, id, deps), message(/não respondeu/));
  await assert.rejects(takeDownProfile(db, profileId, deps), message(/não respondeu/));
  assert.ok((await row())!.publicUrl);
  state.down = false;
  await deleteDossier(db, id, deps);
  assert.deepEqual([await row(), state.deployments.length], [null, 0]);
});

test("se a Cloudflare segura a última versão, o conteúdo sai e fica só o aviso", async () => {
  const { state, deps } = await connect({ stubborn: true });
  await publishDossier(db, id, deps);
  await unpublishDossier(db, id, deps);
  assert.equal(state.deployments.length, 1);
  assert.match(state.deployments[0]!.html, /Esta página saiu do ar/);
  assert.ok(!state.deployments[0]!.html.includes("Ana Prado"));
});

test("projeto apagado na Cloudflare: cria outro e não finge que o antigo está no ar", async () => {
  const { state, deps } = await connect();
  await publishDossier(db, id, deps);
  const before = (await row())!.publicUrl;
  state.projects.clear();
  await unpublishDossier(db, id, deps);
  assert.equal((await row())!.publicUrl, null);
  await publishDossier(db, id, deps);
  assert.notEqual((await row())!.publicUrl, before);
});
