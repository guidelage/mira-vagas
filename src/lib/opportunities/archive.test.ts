import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import type { Db } from "../db/client.ts";
import { memoryDb } from "../db/testing.ts";
import { waitingForYou } from "../home.ts";
import { archive, loadArchived, restore } from "./archive.ts";
import { loadBoard, moveTo } from "./board.ts";
import { loadVotes, saveVerdict } from "./feedback.ts";
import { learn } from "./learning.ts";
import { countAboveCutoff, loadToday } from "./today.ts";

let db: Db;
let me: string;
before(async () => {
  db = await memoryDb();
});
after(() => db.$disconnect());
beforeEach(async () => {
  await db.profile.deleteMany();
  me = (await db.profile.create({ data: { name: "RH", searchQueries: ["RH"] } })).id;
});

let count = 0;
const add = async (title: string, extra: object = {}) => {
  const n = ++count;
  return (await db.opportunity.create({ data: { profileId: me, track: "job", title, source: "Gupy", url: `https://a.example/${n}`, dedupeHash: String(n), publishedAt: new Date(), score: 80, stage: "triaged", ...extra } })).id;
};
const seen = async () => {
  const [today, board] = [await loadToday(db, me), await loadBoard(db, me)];
  return { today: today.opportunities.length, waiting: waitingForYou(today, 70, 0).best.length, drafts: today.pending.length, above: await countAboveCutoff(db, { id: me, cutoff: 70 }), board: board.length };
};

test("arquivar tira de Vagas, da Esteira e das contas de Hoje, e restaurar devolve à mesma etapa e data", async () => {
  const open = await add("Analista de RH");
  const since = new Date(2026, 5, 1);
  const talking = await add("Assistente de RH", { stage: "interview", stageChangedAt: since });
  await db.generatedMaterial.create({ data: { profileId: me, opportunityId: open, kind: "resume" } });
  assert.deepEqual(await seen(), { today: 1, waiting: 0, drafts: 1, above: 1, board: 2 });

  await archive(db, open);
  await archive(db, talking);
  assert.deepEqual(await seen(), { today: 0, waiting: 0, drafts: 0, above: 0, board: 0 });
  assert.deepEqual((await loadArchived(db, me)).map(({ title, stage }) => [title, stage]), [["Assistente de RH", "interview"], ["Analista de RH", "triaged"]]);

  assert.equal(await restore(db, open), true);
  assert.equal(await restore(db, talking), true);
  assert.deepEqual(await seen(), { today: 1, waiting: 0, drafts: 1, above: 1, board: 2 });
  assert.equal((await loadBoard(db, me)).find(({ id }) => id === talking)?.since, since.toISOString());
  assert.deepEqual(await loadArchived(db, me), []);
});

test("arquivar não é voto: não ensina nem apaga o que a pessoa já disse", async () => {
  const id = await add("Analista de RH");
  await archive(db, id);
  assert.deepEqual(await loadVotes(db, me), []);
  await restore(db, id);
  await saveVerdict(db, id, { vote: "down", reason: null });
  await archive(db, id);
  assert.equal((await loadVotes(db, me)).length, 1);
});

test("a cópia do mesmo dia não toma o lugar da arquivada", async () => {
  const same = { location: "Niterói, RJ", payCents: 200_000, payCurrency: "BRL", payPeriod: "month" };
  await add("Analista de RH", same);
  await add("Analista de RH", same);
  const [shown, ...others] = (await loadToday(db, me)).opportunities;
  assert.ok(shown && others.length === 0);
  await archive(db, shown.id);
  assert.deepEqual((await loadToday(db, me)).opportunities, []);
  assert.equal(await restore(db, shown.id), true);
  assert.deepEqual((await loadToday(db, me)).opportunities.map(({ id }) => id), [shown.id]);
});

test("restaurar avisa quando uma regra ainda esconde, e mover volta a acompanhar", async () => {
  const teacher = await add("Auxiliar de Loja");
  const id = await add("Vendedor de Loja");
  await archive(db, id);
  await learn(db, teacher, { terms: "loja" });
  assert.equal(await restore(db, id), false);
  await archive(db, id);
  await moveTo(db, id, "sent");
  assert.deepEqual([(await loadArchived(db, me)).length, (await loadBoard(db, me)).some((item) => item.id === id)], [0, true]);
});
