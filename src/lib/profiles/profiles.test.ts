import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import type { Db } from "../db/client.ts";
import { MIGRATIONS, memoryDb, migrate } from "../db/testing.ts";
import { loadBoard } from "../opportunities/board.ts";
import { countAboveCutoff, loadToday } from "../opportunities/today.ts";
import { addFact, deleteFact, saveFact, verifyFact } from "./facts.ts";
import { InvalidInput, parseFact, parseMoney, parseSearch, parseTerms, splitList } from "./input.ts";
import { endsBeforeStart, formatPeriod, parseMonth } from "./period.ts";
import { createProfile, deleteProfile, findActive, listProfiles, loadRecord, saveFocus, saveSection, setActiveProfile } from "./profiles.ts";

let db: Db;
before(async () => {
  db = await memoryDb();
});
after(() => db.$disconnect());

test("atualizar um banco já em uso não perde nada e deixa as listas novas vazias", async () => {
  const old = await memoryDb(MIGRATIONS.slice(0, 1));
  await old.$executeRaw`INSERT INTO profiles (id, name, skills, "searchQueries", dealbreakers, cutoff, "updatedAt") VALUES ('p', 'Antigo', '["Excel"]', '[]', '[]', 64, CURRENT_TIMESTAMP)`;
  await old.$executeRaw`INSERT INTO fact_bank_items (id, "profileId", category, claim, detail, "updatedAt") VALUES ('f', 'p', 'skill', 'Excel', '6 rotinas', CURRENT_TIMESTAMP)`;
  await migrate(old, MIGRATIONS.slice(1));
  const record = await loadRecord(old, "p");
  assert.deepEqual([record?.cutoff, record?.skills, record?.regimes, record?.workModes], [64, ["Excel"], [], []]);
  assert.deepEqual(record?.facts.map(({ claim, metric }) => [claim, metric]), [["Excel", null]]);
  await old.$disconnect();
});

const errorsOf = (run: () => unknown) => {
  try {
    run();
  } catch (error) {
    if (error instanceof InvalidInput) return Object.keys(error.fields).sort();
    throw error;
  }
  return [];
};
const TERMS = { salaryCurrency: "BRL", hourlyRateCurrency: "BRL", defaultCurrency: "BRL" };
const FACT = { category: "certification", claim: "Coren ativo", detail: "Coren-RJ, enfermeira desde 2016" };

test("valor aceita o jeito brasileiro e o americano, e recusa o que é ambíguo", () => {
  const cases: [string, number | null][] = [
    ["9000", 900_000], ["9.000", 900_000], ["R$ 9.000,50", 900_050], ["US$ 1,250.75", 125_075], ["9,000", 900_000],
    ["110,5", 11_050], ["110.50", 11_050], ["1.284.500,75", 128_450_075], ["€ 60", 6_000], ["0", 0],
    ["9k", null], ["9.00.0", null], ["-50", null], ["9.000 a 12.000", null], ["", null], ["1.2345", null],
  ];
  for (const [text, cents] of cases) assert.equal(parseMoney(text), cents, text);
});

test("período aceita ano ou mês e não inventa precisão", () => {
  assert.deepEqual(["2019", "3/2019", "2019-03", "13/2019", "19", "03/19", "hoje", "2019-3"].map(parseMonth), [
    "2019", "2019-03", "2019-03", null, null, null, null, null,
  ]);
  assert.equal(formatPeriod("2019", null), "desde 2019");
  assert.equal(formatPeriod("2020-03", "2024-07"), "03/2020 a 07/2024");
  assert.equal(formatPeriod(null, "2018"), "até 2018");
  assert.equal(formatPeriod("2024", "2024"), "2024");
  assert.equal(formatPeriod(null, null), null);
  assert.equal(endsBeforeStart("2019-03", "2019"), false);
  assert.equal(endsBeforeStart("2019-03", "2019-02"), true);
});

test("lista separa por linha ou vírgula, sem marcador nem repetido", () => {
  assert.deepEqual(splitList("- SAP\n• Power BI , sap\n\n  Excel   avançado ", true), ["SAP", "Power BI", "Excel avançado"]);
  assert.deepEqual(splitList("Plantão noturno, sem folga\nComissão", false), ["Plantão noturno, sem folga", "Comissão"]);
  assert.deepEqual(errorsOf(() => parseSearch({ skills: "x".repeat(61) })), ["skills"]);
  assert.deepEqual(errorsOf(() => parseSearch({ searchQueries: Array.from({ length: 41 }, (_, i) => i).join("\n") })), ["searchQueries"]);
});

test("condições: sem valor não sobra moeda, e código desconhecido é recusado", () => {
  assert.deepEqual(parseTerms({ ...TERMS, hourlyRate: "45", hourlyRateCurrency: "EUR", workModes: ["onsite", "remote"] }, "both"), {
    regimes: [], workModes: ["remote", "onsite"], location: null, defaultCurrency: "BRL",
    salaryMinCents: null, salaryCurrency: null, hourlyRateMinCents: 4_500, hourlyRateCurrency: "EUR",
  });
  assert.deepEqual(errorsOf(() => parseTerms({ ...TERMS, salary: "30.000.000", hourlyRate: "0" }, "both")), ["hourlyRate", "salary"]);
  assert.deepEqual(errorsOf(() => parseTerms({ ...TERMS, defaultCurrency: "BTC", regimes: ["vip"] }, "both")), ["defaultCurrency", "regimes"]);
  assert.deepEqual(errorsOf(() => parseTerms(null, "both")), ["defaultCurrency", "hourlyRateCurrency", "salaryCurrency"]);
});

test("fato exige afirmação e evidência, e período coerente", () => {
  assert.deepEqual(errorsOf(() => parseFact({})), ["category", "claim", "detail"]);
  assert.deepEqual(errorsOf(() => parseFact({ ...FACT, start: "2020", end: "2019" })), ["end"]);
  assert.deepEqual(errorsOf(() => parseFact({ ...FACT, start: "ontem" })), ["start"]);
  assert.deepEqual(errorsOf(() => parseFact({ ...FACT, claim: "x".repeat(121) })), ["claim"]);
});

test("perfil de qualquer profissão: cria, edita por partes e não repete nome", async () => {
  const id = await createProfile(db, { name: "  Enfermagem  ", headline: "UTI adulto" });
  await saveSection(db, id, "terms", { ...TERMS, salary: "7.500", regimes: ["employee"], workModes: ["onsite"], location: "Niterói" });
  await saveSection(db, id, "search", { searchQueries: "enfermeira UTI, enfermagem intensiva", skills: "Ventilação mecânica", dealbreakers: "Escala 6x1" });
  await saveSection(db, id, "resume", { baseResume: "# Enfermagem\n\nUTI adulto desde 2016." });
  const record = await loadRecord(db, id);
  assert.equal(record?.name, "Enfermagem");
  assert.equal(record?.headline, "UTI adulto");
  assert.deepEqual(record?.salary, { amount: 7500, currency: "BRL" });
  assert.equal(record?.hourlyRate, null);
  assert.deepEqual(record?.searchQueries, ["enfermeira UTI", "enfermagem intensiva"]);
  assert.deepEqual([record?.regimes, record?.workModes, record?.location], [["employee"], ["onsite"], "Niterói"]);
  assert.equal(record?.cutoff, 70);

  await assert.rejects(createProfile(db, { name: "ENFERMAGEM" }), InvalidInput);
  await assert.rejects(createProfile(db, { name: "   " }), InvalidInput);
  await saveSection(db, id, "identity", { name: "enfermagem", headline: "" });
  assert.equal((await loadRecord(db, id))?.headline, null);
  await assert.rejects(saveSection(db, id, "toString" as never, {}), TypeError);
  await assert.rejects(saveSection(db, "nao-existe", "resume", { baseResume: "x" }));
});

test("o foco esconde o outro lado sem apagar nada, nem o que o formulário deixou de mostrar", async () => {
  const id = await createProfile(db, { name: "Departamento Pessoal" });
  assert.equal((await loadRecord(db, id))?.focus, "both");
  await saveSection(db, id, "terms", { ...TERMS, salary: "4.000", hourlyRate: "60", regimes: ["employee"] });
  const ad = { profileId: id, source: "Gupy", publishedAt: new Date(), score: 80 };
  await db.opportunity.create({ data: { ...ad, track: "job", title: "Analista de DP", dedupeHash: "v", payCents: 400_000, payCurrency: "BRL", payPeriod: "month" } });
  await db.opportunity.create({ data: { ...ad, track: "gig", title: "Organizar a folha", dedupeHash: "f" } });

  const seen = async () => [(await loadToday(db, id)).opportunities.length, (await loadBoard(db, id)).length, await countAboveCutoff(db, { id, cutoff: 70 })];
  assert.deepEqual(await seen(), [2, 2, 2]);
  await saveFocus(db, id, "job");
  assert.deepEqual(await seen(), [1, 1, 1]);
  assert.equal((await loadToday(db, id)).opportunities[0]?.track, "job");

  // Só vagas: o formulário não tem valor por hora, e salvar não apaga o que estava guardado.
  await saveSection(db, id, "terms", { defaultCurrency: "BRL", salary: "5.000", salaryCurrency: "BRL" });
  await saveFocus(db, id, "gig");
  await saveSection(db, id, "terms", { defaultCurrency: "BRL", hourlyRate: "70", hourlyRateCurrency: "USD" });
  const record = await loadRecord(db, id);
  assert.deepEqual([record?.salary, record?.hourlyRate, record?.regimes], [{ amount: 5000, currency: "BRL" }, { amount: 70, currency: "USD" }, []]);
  assert.equal((await loadToday(db, id)).opportunities[0]?.track, "gig");

  await saveFocus(db, id, "both");
  assert.deepEqual(await seen(), [2, 2, 2]);
  await assert.rejects(saveFocus(db, id, "tudo"), InvalidInput);
  await assert.rejects(createProfile(db, { name: "Outro", focus: "tudo" }), InvalidInput);
  await deleteProfile(db, id);
});

test("quem só aceitava freela continua assim depois de atualizar", async () => {
  const old = await memoryDb(MIGRATIONS.slice(0, 3));
  for (const [id, regimes] of [["a", '["freelance"]'], ["b", '["employee","freelance"]'], ["c", "[]"]]) {
    await old.$executeRaw`INSERT INTO profiles (id, name, regimes, "updatedAt") VALUES (${id}, ${id}, ${regimes}, CURRENT_TIMESTAMP)`;
  }
  await migrate(old, MIGRATIONS.slice(3));
  const read = async (id: string) => {
    const record = await loadRecord(old, id);
    return [record?.focus, record?.regimes];
  };
  assert.deepEqual([await read("a"), await read("b"), await read("c")], [["gig", []], ["both", ["employee"]], ["both", []]]);
  await old.$disconnect();
});

test("fato escrito à mão nasce conferido; o extraído espera a pessoa", async () => {
  const id = await createProfile(db, { name: "Recursos Humanos" });
  await addFact(db, id, { ...FACT, claim: "Recrutamento", detail: "42 contratações em 2024", metric: "42 contratações", start: "01/2024", end: "12/2024" });
  const extracted = await db.factBankItem.create({ data: { ...FACT, category: "skill", claim: "eSocial", detail: "3 anos", profileId: id } });
  const facts = async () => (await loadRecord(db, id))?.facts ?? [];

  let [mine, theirs] = await facts();
  assert.deepEqual([mine?.metric, mine?.start, mine?.end, mine?.organization], ["42 contratações", "2024-01", "2024-12", null]);
  assert.ok(mine?.verifiedAt);
  assert.equal(theirs?.verifiedAt, null);

  await verifyFact(db, extracted.id);
  await saveFact(db, extracted.id, { category: "skill", claim: "eSocial", detail: "4 anos, folha de 300 pessoas", origin: "Carteira de trabalho" });
  [mine, theirs] = await facts();
  assert.ok(theirs?.verifiedAt);
  assert.deepEqual([theirs.detail, theirs.origin], ["4 anos, folha de 300 pessoas", "Carteira de trabalho"]);

  await deleteFact(db, extracted.id);
  assert.deepEqual((await facts()).map(({ claim }) => claim), ["Recrutamento"]);
  await assert.rejects(addFact(db, "nao-existe", FACT));
});

test("apagar o perfil ativo leva o que é dele, guarda o custo e passa para o próximo", async () => {
  const id = await createProfile(db, { name: "Freela de Tradução" });
  await addFact(db, id, FACT);
  const ad = await db.opportunity.create({
    data: { profileId: id, track: "gig", title: "Legendas", source: "Reddit", dedupeHash: "a", publishedAt: new Date() },
  });
  await db.triageLog.create({ data: { profileId: id, opportunityId: ad.id, provider: "p", model: "m", promptVersion: "1", status: "ok", costMicroUsd: 2_000 } });
  await setActiveProfile(db, id);
  assert.deepEqual((await loadRecord(db, id))?.attached, { opportunities: 1, materials: 0 });

  await deleteProfile(db, id);
  assert.equal(await loadRecord(db, id), null);
  assert.equal(await db.factBankItem.count({ where: { profileId: id } }), 0);
  assert.equal(await db.opportunity.count(), 0);
  assert.equal((await db.triageLog.findFirstOrThrow()).costMicroUsd, 2_000);
  assert.equal((await findActive(db, await listProfiles(db)))?.name, "enfermagem");
});
