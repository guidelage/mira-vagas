import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { checkCron, collectAll, MIN_CRON_SECRET, TASKS } from "./cron.ts";
import { memoryDb } from "./db/testing.ts";

const SECRET = "s".repeat(MIN_CRON_SECRET);

test("cron: só abre com o segredo certo, e sem segredo definido não abre para ninguém", () => {
  assert.equal(checkCron(`Bearer ${SECRET}`, SECRET), "open");
  for (const wrong of [null, "", SECRET, `Bearer ${SECRET}x`, `bearer ${SECRET}`, "Bearer "]) assert.equal(checkCron(wrong, SECRET), "denied", String(wrong));
  for (const unset of ["", "curto"]) assert.equal(checkCron(`Bearer ${unset}`, unset), "unset");
});

test("cron: a Vercel agenda exatamente as tarefas que existem", () => {
  const { crons } = JSON.parse(readFileSync("vercel.json", "utf8")) as { crons: { path: string }[] };
  assert.deepEqual(crons.map(({ path }) => path.replace("/api/cron/", "")), Object.keys(TASKS));
});

test("cron: passa por todos os perfis, menos o de exemplo, e quem espera há mais tempo vai antes", async (t) => {
  const db = await memoryDb();
  t.after(() => db.$disconnect());
  const [a, b, sample, empty] = await Promise.all(
    [["Contábil", false], ["Design", false], ["Exemplo", true], ["Perfil novo", false]].map(([name, isSample]) =>
      db.profile.create({ data: { name: String(name), sample: Boolean(isSample), searchQueries: name === "Perfil novo" ? [] : [String(name)] } }),
    ),
  );
  assert.ok(a && b && sample && empty);
  await db.collectorRun.create({ data: { profileId: a.id, collector: "gupy", source: "Gupy", status: "ok", startedAt: new Date(Date.now() - 1_000) } });
  const seen: string[] = [];
  const total = await collectAll(db, { cipherKey: Buffer.alloc(32), collect: async ({ search }) => (seen.push(search.queries[0] ?? ""), { ads: [], seen: 0, error: null, missing: null }) });
  assert.equal(seen[0], "Design");
  assert.deepEqual([...new Set(seen)].filter((name) => name !== "Perfil novo"), ["Design", "Contábil"]);
  assert.equal((total as { failed: number }).failed, 0);

  // Passou da hora de começar outro: fica para a próxima.
  let clock = 0;
  const late = (await collectAll(db, { cipherKey: Buffer.alloc(32), collect: async () => ({ ads: [], seen: 0, error: null, missing: null }), now: () => new Date((clock += 30_000)) })) as { waiting: number };
  assert.ok(late.waiting > 0);
});
