import assert from "node:assert/strict";
import { test } from "node:test";
import { aboveCutoff, highestScore, stackByScore, unscored } from "./select.ts";

const items = [{ score: 68 }, { score: 91 }, { score: null }, { score: 70 }, { score: 68 }];

test("a nota igual ao corte passa, e a lista vem da maior para a menor", () => {
  assert.deepEqual(aboveCutoff(items, 70), [{ score: 91 }, { score: 70 }]);
});

test("item sem nota nunca passa, nem com corte zero", () => {
  assert.equal(aboveCutoff(items, 0).length, 4);
  assert.deepEqual(unscored(items), [{ score: null }]);
});

test("a maior nota ignora quem ainda não foi triado", () => {
  assert.equal(highestScore(items), 91);
  assert.equal(highestScore([{ score: null }]), null);
  assert.equal(highestScore([{ score: 0 }]), 0);
});

test("a pilha conta repetidas e deixa de fora quem não tem nota", () => {
  assert.deepEqual(stackByScore(items), [
    { score: 68, count: 2 },
    { score: 70, count: 1 },
    { score: 91, count: 1 },
  ]);
});
