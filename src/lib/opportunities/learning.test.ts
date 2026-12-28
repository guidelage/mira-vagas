import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import type { Db } from "../db/client.ts";
import { memoryDb } from "../db/testing.ts";
import type { LearnedRule } from "../profiles/learned.ts";
import { InvalidInput } from "../profiles/input.ts";
import { loadRecord, saveSection } from "../profiles/profiles.ts";
import { loadBlocklist, saveBlocklist } from "./blocklist.ts";
import { loadBoard } from "./board.ts";
import { loadExamples, loadVotes, saveVerdict } from "./feedback.ts";
import { editRule, forget, learn } from "./learning.ts";
import { countAboveCutoff, loadToday } from "./today.ts";

let db: Db;
let me: string;
before(async () => {
  db = await memoryDb();
});
after(() => db.$disconnect());
beforeEach(async () => {
  await db.profile.deleteMany();
  await db.setting.deleteMany();
  me = (await db.profile.create({ data: { name: "RH", searchQueries: ["Analista de Recursos Humanos"], salaryMinCents: 150_000, salaryCurrency: "BRL", workModes: ["hybrid", "remote"], location: "Rio de Janeiro, RJ" } })).id;
});

let count = 0;
const add = async (title: string, extra: object = {}) => {
  const n = ++count;
  const row = await db.opportunity.create({
    data: { profileId: me, track: "job", title, source: "Gupy", url: `https://a.example/${n}`, dedupeHash: String(n), publishedAt: new Date(), location: "Niterói, RJ", engagement: "CLT, híbrido", score: 80, stage: "triaged", ...extra },
  });
  return row.id;
};
const shown = async () => (await loadToday(db, me)).opportunities.map(({ title }) => title).sort();
const profile = async () => (await loadRecord(db, me))!;
const fails = (field: string, pattern: RegExp) => (error: unknown) => error instanceof InvalidInput && pattern.test(error.fields[field] ?? "");

test("fora da área: o termo esconde as outras na hora, conta junto, e desfazer traz de volta", async () => {
  const taught = await add("Auxiliar Administrativo, Restaurante");
  await add("Auxiliar Administrativa");
  await add("Auxiliares Administrativos", { stage: "sent" });
  await add("Analista de Recursos Humanos");
  assert.equal(await countAboveCutoff(db, { id: me, cutoff: 70 }), 3);

  const lesson = await learn(db, taught, { terms: "Auxiliar administrativo" });
  assert.equal(lesson.hidden, 1);
  assert.deepEqual(await shown(), ["Analista de Recursos Humanos", "Auxiliar Administrativo, Restaurante"], "quem ensinou fica, com o Desfazer");
  assert.equal((await loadToday(db, me)).refused, 1);
  assert.equal(await countAboveCutoff(db, { id: me, cutoff: 70 }), 2);
  assert.ok((await loadBoard(db, me)).some(({ stage }) => stage === "sent"), "o que já foi enviado não some");
  assert.deepEqual((await profile()).learned.map((rule) => rule.kind === "term" && [rule.value, rule.from.id]), [["auxiliar administrativo", taught]]);

  await assert.rejects(learn(db, taught, { terms: "auxiliar administrativo" }), fails("rule", /já está/));
  await forget(db, me, lesson.ids);
  assert.equal((await shown()).length, 3);
  assert.deepEqual((await profile()).learned, []);
});

test("um termo nunca esconde a própria busca, e termo vazio ou curto volta com recado", async () => {
  const id = await add("Analista de Loja");
  await assert.rejects(learn(db, id, { terms: "analista" }), fails("terms", /sua própria busca por "Analista de Recursos Humanos"/));
  await assert.rejects(learn(db, id, { terms: "" }), fails("terms", /pelo menos um/));
  await assert.rejects(learn(db, id, { terms: "de" }), fails("terms", /curto/));
  assert.deepEqual((await profile()).learned, []);
});

test("termo que está na busca: avisa todos os que conflitam, e tirar da busca com o bloqueio é uma coisa só", async () => {
  const search = ["Auxiliar Administrativo", "Analista de RH", "Assistente administrativa"];
  await db.profile.update({ where: { id: me }, data: { searchQueries: search } });
  const id = await add("Auxiliar Administrativo, Restaurante");
  await add("Auxiliares Administrativos");
  const refused = await learn(db, id, { terms: "administrativo" }).catch((error: unknown) => error as InvalidInput);
  assert.match((refused as InvalidInput).fields.terms ?? "", /"Auxiliar Administrativo" e "Assistente administrativa"/);
  assert.deepEqual([(await profile()).searchQueries, (await profile()).learned], [search, []], "recusado não muda nada");

  const lesson = await learn(db, id, { terms: "administrativo", dropSearches: true });
  assert.deepEqual([lesson.hidden, (await profile()).searchQueries], [1, ["Analista de RH"]]);
  await forget(db, me, lesson.ids);
  assert.deepEqual([(await profile()).searchQueries, (await profile()).learned], [search, []], "volta na mesma ordem");
});

test("busca tirada por um termo só volta quando nenhum outro bloqueio a esconde", async () => {
  await db.profile.update({ where: { id: me }, data: { searchQueries: ["Auxiliar Administrativo", "RH"] } });
  const id = await add("Auxiliar Administrativo");
  const first = await learn(db, id, { terms: "administrativo", dropSearches: true });
  const second = await learn(db, id, { terms: "auxiliar administrativo" });
  await forget(db, me, first.ids);
  assert.deepEqual((await profile()).searchQueries, ["RH"]);
  await forget(db, me, second.ids);
  assert.deepEqual((await profile()).searchQueries, ["Auxiliar Administrativo", "RH"]);

  // Já bloqueado, e a pessoa põe na busca à mão: tirar de novo também se desfaz.
  await learn(db, id, { terms: "vendas" });
  await db.profile.update({ where: { id: me }, data: { searchQueries: ["Vendas", "RH"] } });
  const again = await learn(db, id, { terms: "vendas", dropSearches: true });
  assert.deepEqual([(await profile()).learned.length, (await profile()).searchQueries], [1, ["RH"]]);
  await forget(db, me, again.ids);
  assert.deepEqual((await profile()).searchQueries, ["Vendas", "RH"]);
});

test("corrigir em Perfis: termo, nível, lugar, piso e empresa, com as mesmas travas", async () => {
  const id = await add("Vaga A", { payCents: 189_400, payCurrency: "BRL", payPeriod: "month", company: "Casa Lua" });
  const [term = ""] = (await learn(db, id, { terms: "loja" })).ids;
  const [level = ""] = (await learn(db, id, { levels: ["junior"] })).ids;
  const [place = ""] = (await learn(db, id, { place: "Niterói" })).ids;
  const [floor = ""] = (await learn(db, id, { floor: "2.000" })).ids;
  const [company = ""] = (await learn(db, id, { company: "Casa Lua" })).ids;
  const edit = (rule: string, value: string, extra: object = {}) => editRule(db, me, rule, { value, ...extra });

  await assert.rejects(edit(term, "recursos humanos"), fails("value", /sua própria busca/));
  await edit(term, "Recursos Humanos", { dropSearches: true });
  assert.deepEqual((await profile()).searchQueries, []);
  await edit(term, "restaurante");
  assert.deepEqual((await profile()).searchQueries, ["Analista de Recursos Humanos"], "o termo novo não a esconde, então ela volta");
  await edit(level, "senior");
  await assert.rejects(edit(level, "chefe"), fails("value", /lista/));
  await assert.rejects(edit(place, "Rio de Janeiro"), fails("value", /no seu perfil/));
  await edit(place, "Duque de Caxias");
  await assert.rejects(edit(floor, "muito"), fails("value", /só o valor/));
  await edit(floor, "2.300");
  await edit(company, "Casa Sol");
  const { learned, salary } = await profile();
  assert.deepEqual(learned.map((rule) => (rule.kind === "floor" ? rule.floor.cents : "value" in rule ? rule.value : rule.kind)), ["restaurante", "senior", "Duque de Caxias", 230_000, "Casa Sol"]);
  assert.deepEqual([salary?.amount, await loadBlocklist(db), learned.every(({ from }) => from.id === id)], [2_300, ["Casa Sol"], true]);
  await forget(db, me, [floor]);
  assert.equal((await profile()).salary?.amount, 1_500, "tirar devolve o de antes do voto");
});

test("os votos aparecem todos, com os que a IA usa marcados, e voltam com a data que tinham", async () => {
  const ids = [];
  for (let i = 0; i < 6; i++) {
    const id = await add(`Vaga ${i}`);
    await saveVerdict(db, id, { vote: "up" }, new Date(2026, 0, i + 1).toISOString());
    ids.push(id);
  }
  const votes = await loadVotes(db, me);
  assert.deepEqual(votes.map(({ title, example }) => [title, example]), [["Vaga 5", true], ["Vaga 4", true], ["Vaga 3", true], ["Vaga 2", true], ["Vaga 1", false], ["Vaga 0", false]]);
  const [last] = votes;
  assert.ok(last);
  await saveVerdict(db, last.opportunityId, null);
  assert.deepEqual((await loadExamples(db, me)).map(({ title }) => title), ["Vaga 4", "Vaga 3", "Vaga 2", "Vaga 1"]);
  await saveVerdict(db, ids[0] ?? "", null);
  await saveVerdict(db, ids[0] ?? "", { vote: "up" }, votes.at(-1)?.at);
  assert.equal((await loadVotes(db, me)).at(-1)?.title, "Vaga 0", "não vira o mais novo");
  await assert.rejects(saveVerdict(db, last.opportunityId, { vote: "up" }, "2999-01-01"), TypeError);
});

test("mudar o salário à mão limpa do banco a regra que deixou de valer", async () => {
  const id = await add("Vaga A", { payCents: 189_400, payCurrency: "BRL", payPeriod: "month" });
  await learn(db, id, { floor: "2.000" });
  await saveSection(db, me, "terms", { regimes: [], workModes: [], defaultCurrency: "BRL", salary: "3.000", salaryCurrency: "BRL", hourlyRateCurrency: "BRL" });
  assert.deepEqual((await db.profile.findUniqueOrThrow({ where: { id: me } })).learned, []);
});

test("valor baixo: sobe o mínimo do perfil, esconde o que paga menos e desfazer devolve o antigo", async () => {
  const pay = (cents: number) => ({ payCents: cents, payCurrency: "BRL", payPeriod: "month" });
  const id = await add("Vaga A", pay(189_400));
  await add("Vaga B", pay(170_000));
  await add("Vaga C", pay(200_000));
  await add("Vaga D");
  assert.equal((await shown()).length, 4, "o mínimo escrito à mão baixa a nota, mas não esconde");
  await assert.rejects(learn(db, id, { floor: "1.894" }), fails("floor", /acima/));
  await assert.rejects(learn(db, id, { floor: "muito" }), fails("floor", /só o valor/));

  const first = await learn(db, id, { floor: "2.000" });
  assert.deepEqual([first.hidden, (await profile()).salary], [1, { amount: 2_000, currency: "BRL" }]);
  const second = await learn(db, id, { floor: "2.500" });
  assert.deepEqual([(await profile()).learned.length, (await profile()).salary?.amount], [1, 2_500], "só o piso que vale aparece");
  await forget(db, me, second.ids);
  assert.equal((await profile()).salary?.amount, 2_000);

  // Quem muda à mão decidiu outra coisa: a regra sai, e desfazer não atropela.
  await saveSection(db, me, "terms", { regimes: [], workModes: [], defaultCurrency: "BRL", salary: "3.000", salaryCurrency: "BRL", hourlyRateCurrency: "BRL" });
  assert.deepEqual((await profile()).learned, []);
  await forget(db, me, first.ids);
  assert.equal((await profile()).salary?.amount, 3_000);
});

test("projeto fechado ganha piso próprio, sem mexer no valor por hora", async () => {
  const pay = (cents: number) => ({ track: "gig", payCents: cents, payCurrency: "BRL", payPeriod: "total" });
  const id = await add("Site A", pay(30_000));
  await add("Site B", pay(20_000));
  assert.equal((await learn(db, id, { floor: "500" })).hidden, 1);
  assert.equal((await profile()).hourlyRate, null);
});

test("nível, lugar, remoto e empresa: cada um vale e volta", async () => {
  const id = await add("Estagiário de RH", { company: "Casa Lua" });
  await add("Estágio em Recursos Humanos");
  await add("Vaga da Lua", { company: "Casa Lua Ltda" });
  const level = await learn(db, id, { levels: ["internship"] });
  assert.equal(level.hidden, 1);
  await assert.rejects(learn(db, id, { levels: [] }), fails("levels", /pelo menos um/));

  await assert.rejects(learn(db, id, { place: "Rio de Janeiro" }), fails("place", /no seu perfil/));
  const place = await learn(db, id, { place: "Niterói" });
  assert.equal(place.hidden, 1);

  await forget(db, me, [...level.ids, ...place.ids]);
  const remote = await learn(db, id, { remote: true });
  assert.equal(remote.hidden, 2, "conta as que saem pela modalidade, sem a que ensinou");
  assert.deepEqual((await profile()).workModes, ["remote"]);
  const company = await learn(db, id, { company: "Casa Lua" });
  assert.deepEqual(await loadBlocklist(db), ["Casa Lua"]);
  assert.deepEqual((await profile()).learned.map(({ kind }) => kind), ["remote", "company"]);

  await forget(db, me, [remote, company].flatMap(({ ids }) => ids));
  assert.deepEqual([(await profile()).workModes, await loadBlocklist(db), (await shown()).length], [["hybrid", "remote"], [], 3]);
});

test("o site da própria fonte não vai para a lista negra, e tirar a empresa de lá tira a regra", async () => {
  const id = await add("Vaga estranha");
  for (const site of ["riovagas.com.br", "https://portal.gupy.io/x", "gupy.io"]) await assert.rejects(learn(db, id, { company: site }), fails("company", /site da fonte/), site);
  await learn(db, id, { company: "golpe.example" });
  await saveBlocklist(db, { blocklist: "" });
  assert.deepEqual((await profile()).learned, []);
});

test("anúncio repetido no dia aparece uma vez, com a maior nota", async () => {
  const twin = { source: "RioVagas", location: "Centro, RJ", payCents: 189_400, payCurrency: "BRL", payPeriod: "month" };
  await add("Auxiliar, Restaurante", { ...twin, score: null });
  const best = await add("Auxiliar - Restaurante", { ...twin, score: 40 });
  await add("Auxiliar, Restaurante", { ...twin, publishedAt: new Date(Date.now() - 3 * 86_400_000) });
  assert.deepEqual((await loadToday(db, me)).opportunities.map(({ score }) => score).sort(), [40, 80]);
  assert.ok((await loadToday(db, me)).opportunities.some(({ id }) => id === best));
});

test("sem nota e velha demais sai da lista; com nota continua", async () => {
  const old = { publishedAt: new Date(Date.now() - 10 * 86_400_000) };
  await add("Velha com nota", old);
  await add("Velha sem nota", { ...old, score: null });
  await saveSection(db, me, "search", { maxAge: "d7" });
  const today = await loadToday(db, me);
  assert.deepEqual([today.opportunities.map(({ title }) => title), today.old], [["Velha com nota"], 1]);
  await saveSection(db, me, "search", { maxAge: "none" });
  assert.equal((await profile()).maxAgeDays, null);
  assert.equal((await loadToday(db, me)).old, 0);
  await saveSection(db, me, "search", {});
  assert.equal((await profile()).maxAgeDays, null, "quem não manda o campo não muda");
  await assert.rejects(saveSection(db, me, "search", { maxAge: "d9000" }), InvalidInput);
});

test("os últimos votos viram exemplo, até quatro de cada lado", async () => {
  for (let i = 0; i < 6; i++) await saveVerdict(db, await add(`Boa ${i}`), { vote: "up" });
  await saveVerdict(db, await add("Ruim"), { vote: "down", reason: "low_pay" });
  const examples = await loadExamples(db, me);
  assert.deepEqual([examples.filter(({ liked }) => liked).length, examples.at(-1)?.title, examples.at(-1)?.reason, examples.at(-1)?.source], [4, "Ruim", "low_pay", "Gupy"]);
});

test("regra guardada de um jeito que não vale mais não derruba o perfil", async () => {
  const rule: LearnedRule = { id: "x", at: new Date().toISOString(), from: { id: "sumiu", title: "Apagada" }, kind: "company", value: "Fora da lista" };
  await db.profile.update({ where: { id: me }, data: { learned: [rule] as object[] } });
  assert.deepEqual((await profile()).learned, []);
});
