import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { SAMPLES } from "../../../prisma/seed/data.ts";
import { seedSamples } from "../../../prisma/seed/samples.ts";
import type { Db } from "../db/client.ts";
import { memoryDb } from "../db/testing.ts";
import { saveVerdict } from "../opportunities/feedback.ts";
import { aroundCutoff, byBand, bySource, loadJudged, type Judged } from "./calibration.ts";
import { loadCalls, loadUsage } from "./usage.ts";

const AUDIT = "exemplo-auditoria";
let db: Db;
before(async () => {
  db = await memoryDb();
  await seedSamples(db, SAMPLES);
});
after(() => db.$disconnect());

const vote = (score: number, up: boolean, source = "Gupy"): Judged => ({ score, up, source });

test("faixas de dez, com 100 na última, e sem faixa vazia", () => {
  const bands = byBand([vote(0, false), vote(9, false), vote(70, true), vote(79, false), vote(90, true), vote(100, true)]);
  assert.deepEqual(bands.map(({ from, to, up, total, mean }) => [from, to, up, total, mean]), [[0, 9, 0, 2, 5], [70, 79, 1, 2, 75], [90, 100, 2, 2, 95]]);
  assert.deepEqual(byBand([]), []);
});

test("por fonte e em volta do corte", () => {
  const judged = [vote(90, true, "Reddit"), vote(80, false), vote(70, true), vote(69, true)];
  assert.deepEqual(bySource(judged).map(({ source, up, total, mean }) => [source, up, total, mean]), [["Gupy", 2, 3, 73], ["Reddit", 1, 1, 90]]);
  const { above, below } = aroundCutoff(judged, 70);
  assert.deepEqual([above.up, above.total, below.up, below.total], [2, 3, 1, 1]);
});

test("vale a nota da triagem que a pessoa julgou, e voto sem nota fica fora", async () => {
  const before = await loadJudged(db, AUDIT);
  assert.ok(before.judged.length > 0 && before.unscored === 0);
  const id = `${AUDIT}-1`;
  await saveVerdict(db, id, { vote: "up" });
  await db.opportunity.update({ where: { id }, data: { score: 10 } });
  const { judged } = await loadJudged(db, AUDIT);
  assert.deepEqual([judged.length, judged.some(({ score }) => score === 91), judged.some(({ score }) => score === 10)], [before.judged.length + 1, true, false]);
  await saveVerdict(db, "exemplo-ia-11", { vote: "down", reason: null });
  assert.deepEqual(await loadJudged(db, "exemplo-ia").then(({ judged, unscored }) => [judged.every(({ source }) => source !== "Remotive"), unscored]), [true, 1]);
});

test("o consumo soma só chamada real, separa modelo e função e sobrevive ao perfil apagado", async () => {
  assert.deepEqual([await loadUsage(db, new Date(0)), await loadCalls(db, 10)], [[], { calls: [], total: 0 }]);
  const profile = await db.profile.create({ data: { name: "RH" } });
  const base = { profileId: profile.id, provider: "gemini", model: "gemini-helium", promptVersion: "1", task: "extraction" as const };
  await db.triageLog.createMany({
    data: [
      { ...base, status: "ok", tokensIn: 2_218, tokensOut: 8_417, costMicroUsd: 66_455, latencyMs: 98_161, createdAt: new Date(Date.now() - 60_000) },
      { ...base, status: "failed", tokensIn: 100, costMicroUsd: 150, latencyMs: 2, error: "Fora do ar." },
      { ...base, task: "triage", model: "saiu-do-catalogo", status: "running", createdAt: new Date(Date.now() - 120_000) },
      { ...base, status: "ok", costMicroUsd: 9, createdAt: new Date(2020, 0) },
    ],
  });
  const usage = await loadUsage(db, new Date(Date.now() - 3_600_000));
  assert.deepEqual(
    usage.map((line) => [line.provider, line.model, line.task, line.calls, line.failed, line.tokensIn, line.tokensOut, line.costMicroUsd, line.latencyMs]),
    [["Google", "Gemini Helium", "extraction", 2, 1, 2_318, 8_417, 66_605, 98_161], ["Google", "saiu-do-catalogo", "triage", 1, 0, 0, 0, 0, null]],
  );
  await db.profile.delete({ where: { id: profile.id } });
  const { calls, total } = await loadCalls(db, 2);
  assert.deepEqual([total, calls.map(({ status, profile, error }) => [status, profile, error])], [4, [["failed", null, "Fora do ar."], ["ok", null, null]]]);
});
