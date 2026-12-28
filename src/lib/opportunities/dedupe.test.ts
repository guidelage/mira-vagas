import assert from "node:assert/strict";
import { test } from "node:test";
import { canonicalUrl, dedupeHash, sameDayKey } from "./dedupe.ts";

test("rastreio, www, barra final e ordem dos parâmetros não criam endereço novo", () => {
  const clean = "https://gupy.io/vaga/10?a=1&b=2";
  assert.equal(canonicalUrl("http://www.gupy.io/vaga/10/?b=2&utm_source=x&a=1&gclid=9#topo"), clean);
  assert.equal(canonicalUrl(clean), clean);
  assert.notEqual(canonicalUrl("https://gupy.io/vaga/11"), canonicalUrl("https://gupy.io/vaga/10"));
});

test("endereço que não é de página vira null", () => {
  for (const bad of [null, "", "vaga", "javascript:alert(1)", "mailto:a@example.com"]) assert.equal(canonicalUrl(bad), null);
});

test("a mesma vaga em dois portais tem o mesmo hash", () => {
  const gupy = { company: "Cobalto Saúde", title: "Coordenação de Auditoria", url: "https://gupy.io/1" };
  assert.equal(dedupeHash(gupy), dedupeHash({ company: "COBALTO SAUDE", title: "Coordenacao de  Auditoria!", url: "https://vagas.com/2" }));
  assert.notEqual(dedupeHash(gupy), dedupeHash({ ...gupy, company: "Grupo Vereda" }));
});

test("sem empresa, dois anúncios de título igual continuam separados", () => {
  const title = "Preciso de um painel";
  assert.notEqual(dedupeHash({ title, url: "https://example.com/a" }), dedupeHash({ title, url: "https://example.com/b" }));
});

test("mesma fonte, mesmo dia, mesmo título, cidade e valor é o mesmo anúncio; sem cidade ou valor não dá para afirmar", () => {
  const post = { source: "RioVagas", title: "Auxiliar Administrativo, Restaurante", company: null, location: "Rio de Janeiro, RJ", pay: { cents: 189_400, currency: "BRL", period: "month" }, publishedAt: new Date(2026, 11, 25, 9) } as const;
  const key = sameDayKey(post);
  assert.equal(sameDayKey({ ...post, title: "AUXILIAR ADMINISTRATIVO - RESTAURANTE", publishedAt: new Date(2026, 11, 25, 22) }), key);
  for (const other of [{ location: "Niterói, RJ" }, { pay: { ...post.pay, cents: 200_000 } }, { source: "Gupy" }, { publishedAt: new Date(2026, 11, 26, 1) }]) assert.notEqual(sameDayKey({ ...post, ...other }), key);
  for (const vague of [{ location: null }, { pay: null }, { company: "Casa Lua" }]) assert.equal(sameDayKey({ ...post, ...vague }), null);
});
