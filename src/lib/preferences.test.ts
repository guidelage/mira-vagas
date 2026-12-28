import assert from "node:assert/strict";
import { test } from "node:test";
import { parseTheme } from "./preferences.ts";

test("cookie adulterado volta ao tema do sistema", () => {
  assert.equal(parseTheme("dark"), "dark");
  assert.equal(parseTheme("neon"), "system");
  assert.equal(parseTheme(undefined), "system");
});
