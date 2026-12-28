import assert from "node:assert/strict";
import { test } from "node:test";
import { parseSplits, parseTheme } from "./preferences.ts";

test("cookie adulterado volta ao tema do sistema", () => {
  assert.equal(parseTheme("dark"), "dark");
  assert.equal(parseTheme("neon"), "system");
  assert.equal(parseTheme(undefined), "system");
});

test("a largura guardada só vale dentro dos limites", () => {
  assert.deepEqual(parseSplits("vagas:45|material:70"), { vagas: 45, material: 70 });
  assert.deepEqual(parseSplits("vagas:99|material:abc|outra:50|constructor:50"), {});
  assert.deepEqual(parseSplits(undefined), {});
});
