import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { SAMPLES } from "../../../prisma/seed/data.ts";
import { seedSamples } from "../../../prisma/seed/samples.ts";
import type { Db } from "../db/client.ts";
import { memoryDb } from "../db/testing.ts";
import { saveBlocklist } from "./blocklist.ts";
import { advanceTo, loadBoard, moveTo } from "./board.ts";
import { daysIn, isStalled, measures, nextStage, railOf, type BoardItem } from "./stages.ts";
import { loadToday } from "./today.ts";
import type { Pay } from "./types.ts";

const AUDIT = "exemplo-auditoria";
let db: Db;
before(async () => {
  db = await memoryDb();
  await seedSamples(db, SAMPLES);
});
after(() => db.$disconnect());

const stageOf = async (id: string) => (await db.opportunity.findUniqueOrThrow({ where: { id } })).stage;
const item = (id: string, over: Partial<BoardItem>) => ({ id, stage: "sent", since: "2026-12-20T12:00:00Z", score: 80, ...over }) as BoardItem;

test("a Esteira traz só o perfil pedido, sem o que foi descartado nem bloqueado", async () => {
  const board = await loadBoard(db, AUDIT);
  assert.equal(board.length, 27);
  assert.deepEqual(["triaged", "material_ready", "sent", "interview"].map((stage) => board.filter((one) => one.stage === stage).length), [23, 2, 1, 1]);
  await saveBlocklist(db, { blocklist: "Banco Serra" });
  assert.equal((await loadBoard(db, AUDIT)).filter(({ company }) => company === "Banco Serra").length, 0);
  await saveBlocklist(db, { blocklist: "" });
});

test("mover grava a etapa, zera os dias parados e desfazer devolve a data", async () => {
  const id = `${AUDIT}-1`;
  const { stage, stageChangedAt } = await db.opportunity.findUniqueOrThrow({ where: { id } });
  await moveTo(db, id, "sent");
  assert.equal(await stageOf(id), "sent");
  assert.ok(!(await loadToday(db, AUDIT)).opportunities.some((one) => one.id === id));
  assert.equal(daysIn((await loadBoard(db, AUDIT)).find((one) => one.id === id)!, new Date().toISOString()), 0);

  await moveTo(db, id, stage, stageChangedAt.toISOString());
  assert.deepEqual((await db.opportunity.findUniqueOrThrow({ where: { id } })).stageChangedAt, stageChangedAt);
  for (const [bad, since] of [["dismissed", null], ["x", null], [undefined, null], ["sent", "ontem"], ["sent", "2999-01-01"]] as const) {
    await assert.rejects(moveTo(db, id, bad, since), TypeError);
  }
  await assert.rejects(moveTo(db, "nao-existe", "sent"));
  assert.equal(await stageOf(id), stage);
});

test("o que o MiraVagas faz sozinho só leva para a frente", async () => {
  const [triaged, interview, dismissed] = [2, 27, 28].map((n) => `${AUDIT}-${n}`) as [string, string, string];
  for (const id of [triaged, interview, dismissed]) await advanceTo(db, id, "material_ready");
  assert.deepEqual(await Promise.all([triaged, interview, dismissed].map(stageOf)), ["material_ready", "interview", "dismissed"]);
});

test("enviou por conta própria: o rascunho para de esperar em Hoje", async () => {
  const { opportunityId } = await db.generatedMaterial.findFirstOrThrow({ where: { profileId: AUDIT, kind: "proposal" } });
  const before = (await loadToday(db, AUDIT)).pending.length;
  await moveTo(db, opportunityId!, "sent");
  assert.equal((await loadToday(db, AUDIT)).pending.length, before - 1);
});

const job = (amount: number | null, currency: Pay["currency"] = "BRL", period: Pay["period"] = "month") => ({ track: "job" as const, pay: amount === null ? null : { amount, currency, period } });
const gig = (amount: number, currency: Pay["currency"] = "BRL", period: Pay["period"] = "total") => ({ ...job(amount, currency, period), track: "gig" as const });
const read = (...args: Parameters<typeof measures>) => measures(...args).map(({ kind, track, currency, period, amount, upTo }) => [kind, track, currency, period, amount, upTo]);

test("salários de várias vagas viram média e teto, e nunca soma", () => {
  assert.deepEqual(read([]), []);
  assert.deepEqual(read([job(1_800), job(2_400), job(3_000), job(4_800), job(null)]), [["average", "job", "BRL", "month", 3_000, 4_800]]);
  assert.deepEqual(read([job(1_894.5)]), [["average", "job", "BRL", "month", 1_894.5, null]], "uma vaga só mostra o valor dela, com centavos");
  assert.deepEqual(read([job(9_000), job(5_000, "USD"), job(120_000, "USD", "year"), job(40, "USD", "hour"), job(70, "USD", "hour")].slice(3)), [["range", "job", "USD", "hour", 40, 70]]);
  assert.deepEqual(read([job(2_000), ...Array.from({ length: 9 }, () => job(null))]), [], "um valor em dez vagas não representa o trilho");
});

test("projeto só se soma quando a pessoa vê só freelas, e moeda nunca se mistura", () => {
  const gigs = [gig(4_800), gig(1_200.1), gig(900, "EUR"), gig(35, "USD", "hour"), gig(70, "USD", "hour")];
  assert.deepEqual(read(gigs, { gigs: true }), [["sum", "gig", "BRL", "total", 6_000.1, null], ["range", "gig", "USD", "hour", 35, 70], ["sum", "gig", "EUR", "total", 900, null]]);
  assert.deepEqual(read([gig(1_000), gig(2_000), gig(6_000), job(2_500)]), [["average", "gig", "BRL", "total", 3_000, 6_000], ["average", "job", "BRL", "month", 2_500, null]]);
});

test("cada trilho tem a sua ordem, e só o que está em andamento fica parado", () => {
  const items = [
    item("nova", {}), item("velha", { since: "2026-12-01T12:00:00Z" }),
    item("baixa", { stage: "triaged", score: 40 }), item("sem", { stage: "triaged", score: null }), item("alta", { stage: "triaged", score: 91, since: "2026-11-01T12:00:00Z" }),
    item("fim-1", { stage: "closed" }), item("fim-2", { stage: "closed", since: "2026-12-22T12:00:00Z" }),
  ];
  const ids = (stage: BoardItem["stage"]) => railOf(items, stage).map(({ id }) => id);
  assert.deepEqual([ids("sent"), ids("triaged"), ids("closed"), ids("found")], [["velha", "nova"], ["alta", "baixa", "sem"], ["fim-2", "fim-1"], []]);
  const now = "2026-12-26T12:00:00Z";
  assert.deepEqual(items.filter((one) => isStalled(one, now)).map(({ id }) => id), ["velha"]);
  assert.deepEqual([nextStage("found"), nextStage("closed")], ["triaged", null]);
});
