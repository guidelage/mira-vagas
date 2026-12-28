import assert from "node:assert/strict";
import { test } from "node:test";
import { memoryDb } from "../db/testing.ts";
import { blocker, loadBlocklist, saveBlocklist } from "./blocklist.ts";
import { countAboveCutoff, loadToday } from "./today.ts";

test("bloqueia a empresa inteira e o domínio com subdomínios, e mais nada", () => {
  const blocked = blocker(["Vale", "Aço & Cia", "acme.com.br"]);
  const ad = (company: string | null, url: string | null = null) => blocked({ company, url });
  assert.deepEqual([ad("VALE S.A."), ad("Aco & Cia Ltda."), ad("Vale Verde"), ad(null)], [true, true, false, false]);
  assert.deepEqual(
    ["https://acme.com.br/vaga/1", "https://jobs.acme.com.br/1", "https://naoacme.com.br/1", "sem endereço"].map((url) => ad("Outra", url)),
    [true, true, false, false],
  );
});

test("endereço colado vira domínio, e a lista esconde de Hoje e da contagem sem apagar nada", async () => {
  const db = await memoryDb();
  const { id } = await db.profile.create({ data: { name: "P", cutoff: 70 } });
  const ad = { profileId: id, track: "job" as const, source: "Teste", publishedAt: new Date(), score: 90 };
  await db.opportunity.createMany({
    data: [
      { ...ad, title: "A", company: "Acme Ltda", dedupeHash: "a" },
      { ...ad, title: "B", company: "Outra", url: "https://vagas.ruim.com/2", dedupeHash: "b" },
      { ...ad, title: "C", company: "Boa", dedupeHash: "c" },
    ],
  });
  assert.equal(await countAboveCutoff(db, { id, cutoff: 70 }), 3);
  await saveBlocklist(db, { blocklist: "Acme, https://www.ruim.com/vagas\nruim.com\nACME" });
  assert.deepEqual(await loadBlocklist(db), ["Acme", "ruim.com"]);
  assert.deepEqual((await loadToday(db, id)).opportunities.map(({ title }) => title), ["C"]);
  assert.equal(await countAboveCutoff(db, { id, cutoff: 70 }), 1);
  await saveBlocklist(db, { blocklist: "" });
  assert.equal((await loadToday(db, id)).opportunities.length, 3);
  await db.$disconnect();
});
