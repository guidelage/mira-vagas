import assert from "node:assert/strict";
import { test } from "node:test";
import { suggestPlace } from "../places.ts";
import type { WorkMode } from "../profiles/types.ts";
import { reachOf } from "./reach.ts";

const RIO: { location: string | null; workModes: WorkMode[] } = { location: "Niterói, RJ", workModes: [] };
const reach = (location: string | null, engagement: string | null, wants = RIO) => reachOf(wants, { location, engagement });

test("fora do estado sai; remoto, mesmo estado e o que a fonte não diz ficam", () => {
  assert.equal(reach("São Paulo, SP", "CLT, presencial"), "away");
  assert.equal(reach("Curitiba, PR", "CLT, híbrido"), "away");
  assert.equal(reach("Belo Horizonte, MG", null), "away", "vaga com cidade e sem modalidade é presencial até prova em contrário");
  assert.equal(reach("Rio de Janeiro., RJ", "Estágio, presencial"), "near");
  assert.equal(reach("Remoto", "Tempo integral"), "remote");
  assert.equal(reach("Remoto, LATAM only", "Contrato"), "remote");
  assert.equal(reach(null, "CLT"), "unknown");
});

test("sem local no perfil nada sai por região, e a modalidade do perfil vale sempre", () => {
  assert.equal(reach("São Paulo, SP", "CLT, presencial", { location: null, workModes: [] }), "unknown");
  assert.equal(reach("Niterói, RJ", "CLT, presencial", { ...RIO, workModes: ["remote"] }), "away");
  assert.equal(reach("Remoto", null, { ...RIO, workModes: ["onsite", "hybrid"] }), "away");
  assert.equal(reach("Niterói, RJ", null, { ...RIO, workModes: ["remote"] }), "near", "sem modalidade declarada, não dá para eliminar");
});

test("o local sugerido vem do cabeçalho do currículo, e não de um emprego", () => {
  assert.equal(suggestPlace("Ana Prado\nana@exemplo.test | Niterói, RJ | (21) 90000-0000"), "Niterói, RJ");
  assert.equal(suggestPlace("Ana Prado\nRio de Janeiro/RJ"), "Rio de Janeiro, RJ");
  assert.equal(suggestPlace("Ana Prado\nSão José dos Campos - SP"), "São José dos Campos, SP");
  assert.equal(suggestPlace(`Ana Prado\n${"Resumo da pessoa. ".repeat(40)}\nLoja Sul, Recife, PE`), null);
  assert.equal(suggestPlace("Ana Prado, HR\nTI"), null);
  assert.equal(suggestPlace(null), null);
});
