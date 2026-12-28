import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { SAMPLES, extremeSamples } from "../../prisma/seed/data.ts";
import { removeSamples, seedSamples } from "../../prisma/seed/samples.ts";
import { loadSources, summarize } from "./collectors/status.ts";
import type { Db } from "./db/client.ts";
import { memoryDb, migrate, MIGRATIONS } from "./db/testing.ts";
import { parseVerdict, saveVerdict } from "./opportunities/feedback.ts";
import { loadToday } from "./opportunities/today.ts";
import type { Focus } from "./profiles/types.ts";
import { findActive, listProfiles, saveCutoff, setActiveProfile } from "./profiles/profiles.ts";
import { setSetting } from "./settings.ts";

const AUDIT = "exemplo-auditoria";
const AI = "exemplo-ia";
let db: Db;

before(async () => {
  db = await memoryDb();
  await seedSamples(db, SAMPLES);
});
after(() => db.$disconnect());

const active = async () => (await findActive(db, await listProfiles(db)))?.id;
const verdictOf = async (id: string) => (await loadToday(db, AUDIT)).opportunities.find((item) => item.id === id)?.verdict;

test("Hoje traz só o que pede decisão, com prova, custo e rascunhos do perfil", async () => {
  const today = await loadToday(db, AUDIT);
  assert.equal(today.opportunities.length, 23);
  const best = today.opportunities.find(({ score }) => score === 91);
  assert.deepEqual(best?.pay, { amount: 16500, currency: "BRL", period: "month" });
  assert.deepEqual(best?.evidence.at(-1), { requirement: "Gestão de equipe", fact: null });
  assert.ok(best?.triage && best.triage.costUSD > 0 && best.triage.costUSD < 0.01);
  assert.deepEqual(today.pending.map(({ title, status }) => [title, status]), [
    ["Proposta para Ateliê Norte", "Rascunho pronto, falta sua revisão"],
    ["Currículo para Cobalto Saúde", "1 frase sem fato que comprove"],
  ]);
});

test("o perfil ativo fica salvo, e perfil que não existe é recusado", async () => {
  assert.equal(await active(), AUDIT);
  await setActiveProfile(db, AI);
  assert.equal(await active(), AI);
  await assert.rejects(setActiveProfile(db, "nao-existe"));
  assert.equal(await active(), AI);
  await setActiveProfile(db, AUDIT);
});

test("o corte é de cada perfil e só aceita inteiro de 0 a 100", async () => {
  await saveCutoff(db, AUDIT, 0);
  await saveCutoff(db, AI, 100);
  for (const bad of [-1, 101, 7.5, Number.NaN]) await assert.rejects(saveCutoff(db, AUDIT, bad), RangeError);
  const cutoffs = Object.fromEntries((await listProfiles(db)).map(({ id, cutoff }) => [id, cutoff]));
  assert.deepEqual([cutoffs[AUDIT], cutoffs[AI]], [0, 100]);
});

test("👍/👎 e motivo persistem, trocam sem duplicar e podem ser desfeitos", async () => {
  const id = `${AUDIT}-1`;
  assert.equal(await verdictOf(id), null);
  await saveVerdict(db, id, { vote: "down", reason: null });
  await saveVerdict(db, id, { vote: "down", reason: "low_pay" });
  assert.deepEqual(await verdictOf(id), { vote: "down", reason: "low_pay" });
  const saved = await db.feedbackEval.findUniqueOrThrow({ where: { opportunityId: id } });
  assert.equal(saved.triageLogId, `${AUDIT}-triagem-1`);

  await saveVerdict(db, id, { vote: "up" });
  assert.deepEqual(await verdictOf(id), { vote: "up" });
  assert.equal((await db.feedbackEval.findUniqueOrThrow({ where: { opportunityId: id } })).reason, null);
  await saveVerdict(db, id, null);
  assert.equal(await verdictOf(id), null);
  await assert.rejects(saveVerdict(db, "nao-existe", { vote: "up" }));
});

test("retorno malformado não chega ao banco", () => {
  assert.equal(parseVerdict(null), null);
  assert.deepEqual(parseVerdict({ vote: "down" }), { vote: "down", reason: null });
  assert.deepEqual(parseVerdict({ vote: "up", reason: "scam" }), { vote: "up" });
  for (const bad of [undefined, "up", {}, { vote: "x" }, { vote: "down", reason: "outro" }, { vote: "down", reason: 1 }]) {
    assert.throws(() => parseVerdict(bad), TypeError);
  }
});

test("fonte no ar é a que deu certo na última vez", async () => {
  const statusOf = async (profile: { id: string; focus: Focus }) => summarize(await loadSources(db, profile, new Date()));
  const status = await statusOf({ id: AUDIT, focus: "both" });
  // A RioVagas fica fora: só anuncia no Rio, e este perfil procura em São Paulo.
  assert.deepEqual([status.online, status.total], [9, 10]);
  assert.ok(status.lastRun);
  assert.equal((await statusOf({ id: AUDIT, focus: "gig" })).total, 7);
  const empty = await db.profile.create({ data: { name: "Sem coleta" } });
  assert.deepEqual(await statusOf(empty), { online: 0, total: 0, lastRun: null });
  await db.profile.delete({ where: { id: empty.id } });
});

test("a mesma vaga não entra duas vezes no mesmo perfil, mas entra em outro", async () => {
  const copy = await db.opportunity.findUniqueOrThrow({
    where: { id: `${AUDIT}-1` },
    omit: { id: true, updatedAt: true, evidence: true, redFlags: true, collectorRunId: true },
  });
  await assert.rejects(db.opportunity.create({ data: copy }), { code: "P2002" });
  await assert.rejects(db.opportunity.create({ data: { ...copy, canonicalUrl: "https://outro.example/1" } }), { code: "P2002" });
  await db.opportunity.create({ data: { ...copy, profileId: AI } });
});

test("rodar o seed de novo ou limpar não toca em perfil de verdade", async () => {
  const mine = await db.profile.create({ data: { name: "Meu perfil", cutoff: 55 } });
  await db.triageLog.create({ data: { profileId: mine.id, provider: "p", model: "m", promptVersion: "1", status: "ok" } });
  await setActiveProfile(db, mine.id);

  await seedSamples(db, [...SAMPLES, ...extremeSamples()]);
  assert.equal(await active(), mine.id);
  assert.equal((await listProfiles(db)).length, 7);
  assert.equal((await loadToday(db, "exemplo-pior-caso")).opportunities.length, 300);
  assert.deepEqual(await loadToday(db, "exemplo-vazio"), { refused: 0, old: 0, opportunities: [], pending: [], place: { known: false, suggestion: null }, acceptsRemote: true });

  assert.equal(await removeSamples(db), 6);
  assert.deepEqual((await listProfiles(db)).map(({ name, cutoff }) => [name, cutoff]), [["Meu perfil", 55]]);
  assert.equal(await db.triageLog.count(), 1);
  assert.equal(await db.opportunity.count(), 0);
});

test("tirar a Prospecção leva só o que é dela: Carreira, chaves de IA e custo ficam", async () => {
  const cut = MIGRATIONS.indexOf("20261228010000_so_carreira");
  const old = await memoryDb(MIGRATIONS.toSpliced(cut, 1)); // o cliente de hoje já pede as colunas que vieram depois
  await seedSamples(old, SAMPLES);
  for (const key of ["ai.gemini.key", "ai.dailyCapCents", "cloudflare.token", "profile.active", "offer.active", "pages.seen", "pilot.config", "whatsapp.meta", "payments.pix", "prospecting.cutoff"]) await setSetting(old, key, "x");
  await old.$executeRawUnsafe(`INSERT INTO "triage_logs" ("id", "provider", "model", "promptVersion", "status", "costMicroUsd", "task") VALUES ('velho', 'google', 'm', '1', 'ok', 900, 'reply')`);
  const read = async () => ({
    profiles: await old.profile.findMany({ orderBy: { id: "asc" } }),
    facts: await old.factBankItem.findMany({ orderBy: { id: "asc" } }),
    opportunities: await old.opportunity.findMany({ orderBy: { id: "asc" } }),
    materials: await old.generatedMaterial.findMany({ orderBy: { id: "asc" } }),
    votes: await old.feedbackEval.findMany({ orderBy: { id: "asc" } }),
    runs: await old.collectorRun.findMany({ orderBy: { id: "asc" } }),
    logs: await old.triageLog.findMany({ where: { id: { not: "velho" } }, orderBy: { id: "asc" } }),
  });
  const before = await read();
  assert.ok(before.opportunities.length > 0 && before.facts.length > 0 && before.votes.length > 0);

  await migrate(old, MIGRATIONS.slice(cut, cut + 1));

  assert.deepEqual(await read(), before);
  assert.deepEqual((await old.setting.findMany({ orderBy: { key: "asc" } })).map(({ key }) => key), ["ai.dailyCapCents", "ai.gemini.key", "cloudflare.token", "profile.active"]);
  assert.deepEqual(await old.triageLog.findUnique({ where: { id: "velho" }, select: { task: true, costMicroUsd: true } }), { task: "outreach", costMicroUsd: 900 });
  const tables = await old.$queryRawUnsafe<{ name: string }[]>(`SELECT name FROM sqlite_master WHERE type = 'table'`);
  assert.deepEqual(tables.filter(({ name }) => /^(offers|lead|page|conversations|messages|charges|pilot)/.test(name)), []);
  await old.$disconnect();
});
