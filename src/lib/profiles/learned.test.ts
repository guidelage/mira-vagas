import assert from "node:assert/strict";
import { test } from "node:test";
import type { Opportunity, Pay } from "../opportunities/types.ts";
import { hasTerm, levelsIn, nextFloor, refusedBy, suggest, suggestTerms, type LearningProfile, type Listing, type Refusals } from "./learned.ts";

const NONE: Refusals = { terms: [], levels: [], places: [], floors: [] };
const AD: Listing = { title: "Auxiliar Administrativo, Restaurante", location: "Niterói, RJ", engagement: "CLT, presencial", pay: { amount: 1_894, currency: "BRL", period: "month" } };
const PROFILE: LearningProfile = { searchQueries: ["Analista de Recursos Humanos"], location: "Rio de Janeiro, RJ", workModes: [], salary: null, hourlyRate: null, learned: [] };
const refused = (refusals: Partial<Refusals>, ad: Partial<Listing> = {}) => refusedBy({ ...NONE, ...refusals }, { ...AD, ...ad });

test("o núcleo do cargo vira sugestão, e o que a pessoa busca nunca é sugerido", () => {
  assert.deepEqual(suggestTerms("Auxiliar Administrativo, Restaurante", ["Analista de RH"]), ["auxiliar administrativo", "administrativo", "restaurante"]);
  assert.deepEqual(suggestTerms("Vendedor(a) Júnior - Loja", []), ["vendedor", "loja"]);
  assert.deepEqual(suggestTerms("Estágio em Enfermagem", []), ["enfermagem"]);
  assert.deepEqual(suggestTerms("Auxiliar Administrativo, Restaurante", ["Assistente administrativo"]), ["auxiliar administrativo", "restaurante", "administrativo"], "o que esconderia a própria busca vem por último");
  assert.deepEqual(suggestTerms("Analista de Recursos Humanos", PROFILE.searchQueries), ["analista de recursos humanos", "recursos humanos"]);
  assert.deepEqual(suggestTerms("Analista", []), [], "cargo genérico sozinho esconderia tudo");
});

test("termo vale em qualquer gênero e número, inteiro e na ordem", () => {
  for (const title of ["AUXILIAR ADMINISTRATIVA", "Auxiliares Administrativos", "Auxiliar administrativo(a) júnior"]) assert.ok(hasTerm(title, "auxiliar administrativo"), title);
  for (const title of ["Auxiliar de Cozinha", "Administrativo auxiliar", "Assistente de Administração"]) assert.ok(!hasTerm(title, "auxiliar administrativo"), title);
  assert.ok(!hasTerm("Qualquer coisa", " - "));
});

test("cada regra elimina só o que com certeza cai nela", () => {
  assert.equal(refused({}), null);
  assert.equal(refused({ terms: ["administrativo"] }), "term");
  assert.equal(refused({ levels: ["internship"] }, { engagement: "Estágio, híbrido" }), "level");
  assert.equal(refused({ levels: ["junior"] }, { title: "Analista Júnior ou Pleno" }), null, "ainda serve a quem recusou só um dos níveis");
  assert.equal(refused({ levels: ["management"] }, { title: "Product Manager" }), null);
  assert.equal(refused({ places: ["Niterói"] }), "place");
  assert.equal(refused({ places: ["RJ"] }), "place");
  assert.equal(refused({ places: ["Niterói"] }, { location: "Remoto, Niterói" }), null);
  assert.equal(refused({ places: ["Niterói"] }, { location: null }), null);
  const floors: Refusals["floors"] = [{ cents: 200_000, currency: "BRL", period: "month" }];
  const pay = (amount: number, currency: Pay["currency"] = "BRL", period: Pay["period"] = "month") => refused({ floors }, { pay: { amount, currency, period } });
  assert.deepEqual([pay(1_894), pay(2_000), pay(23_000, "BRL", "year"), pay(900, "USD"), pay(50, "BRL", "hour"), refused({ floors }, { pay: null })], ["floor", null, "floor", null, null, null]);
});

test("nível sai do título e do vínculo", () => {
  assert.deepEqual(levelsIn({ title: "Coordenadora de RH Sênior", engagement: "CLT" }), ["senior", "coordination"]);
  assert.deepEqual(levelsIn({ title: "Jovem Aprendiz", engagement: null }), ["apprentice"]);
  assert.deepEqual(levelsIn({ title: "Assistente de RH", engagement: "Estágio" }), ["internship"]);
});

test("cada motivo sugere a sua regra", () => {
  const item = { title: AD.title, company: "Casa Lua", location: "Niterói, RJ", engagement: "CLT, presencial", pay: AD.pay } as Opportunity;
  assert.deepEqual(suggest(item, "low_pay", PROFILE), { kind: "floor", amount: 2_000, currency: "BRL", period: "month", now: null });
  assert.equal(suggest({ ...item, pay: null }, "low_pay", PROFILE), null);
  assert.deepEqual(suggest({ ...item, title: "Estagiário de RH" }, "seniority", PROFILE), { kind: "levels", found: ["internship"] });
  assert.deepEqual(suggest(item, "location", PROFILE), { kind: "place", city: "Niterói", remote: true });
  assert.deepEqual(suggest(item, "location", { ...PROFILE, location: "Niterói, RJ" }), { kind: "place", city: null, remote: true }, "a própria cidade não é sugerida");
  assert.equal(suggest({ ...item, location: "Remoto", engagement: "PJ" }, "location", PROFILE), null);
  assert.deepEqual(suggest(item, "scam", PROFILE), { kind: "company", value: "Casa Lua" });
  assert.equal(suggest({ ...item, company: null }, "scam", PROFILE), null);
  assert.deepEqual([1_894, 2_000, 45, 480, 12_300].map(nextFloor), [2_000, 2_500, 50, 500, 13_000]);
});
