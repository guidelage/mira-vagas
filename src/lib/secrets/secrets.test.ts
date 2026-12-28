import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { memoryDb } from "../db/testing.ts";
import { getSetting, readSecret, saveSecret, setSetting } from "../settings.ts";
import { UnreadableSecretError, decrypt, encrypt } from "./cipher.ts";
import { loadKey } from "./key.ts";

const folder = mkdtempSync(join(tmpdir(), "miravagas-teste-"));
after(() => rmSync(folder, { recursive: true }));

const key = randomBytes(32);
const API_KEY = "chave-de-teste-ção-123";

test("abre o que cifrou, e cifrar duas vezes nunca dá o mesmo texto", () => {
  const sealed = encrypt(API_KEY, key, "llm.key");
  assert.equal(decrypt(sealed, key, "llm.key"), API_KEY);
  assert.notEqual(sealed, encrypt(API_KEY, key, "llm.key"));
});

test("não abre com outra chave, em outra configuração, alterado ou com etiqueta curta", () => {
  const sealed = encrypt(API_KEY, key, "llm.key");
  const [version, iv, tag, body] = sealed.split(".") as [string, string, string, string];
  const flipped = Buffer.from(body, "base64url");
  flipped[0]! ^= 1;
  const shortTag = Buffer.from(tag, "base64url").subarray(0, 4).toString("base64url");

  assert.throws(() => decrypt(sealed, randomBytes(32), "llm.key"), UnreadableSecretError);
  assert.throws(() => decrypt(sealed, key, "outra.key"), UnreadableSecretError);
  assert.throws(() => decrypt([version, iv, tag, flipped.toString("base64url")].join("."), key, "llm.key"), UnreadableSecretError);
  assert.throws(() => decrypt([version, iv, shortTag, body].join("."), key, "llm.key"), UnreadableSecretError);
  assert.throws(() => decrypt("texto puro", key, "llm.key"), UnreadableSecretError);
});

test("a chave em arquivo nasce uma vez e não é trocada", () => {
  const file = join(folder, "dados", "mira.key");
  const first = loadKey(undefined, file);
  assert.equal(first.length, 32);
  assert.deepEqual(loadKey(undefined, file), first);
});

test("arquivo de chave corrompido e MIRA_SECRET curta dão erro, não uma chave fraca", () => {
  const file = join(folder, "ruim.key");
  writeFileSync(file, "abc");
  assert.throws(() => loadKey(undefined, file), /corrompido/);
  assert.equal(readFileSync(file, "utf8"), "abc");
  assert.throws(() => loadKey("curta", file), /32 caracteres/);
  assert.equal(loadKey("x".repeat(32), file).length, 32);
});

test("na nuvem a chave só vem de MIRA_SECRET, e nada é gravado no disco", () => {
  const file = join(folder, "nuvem", "mira.key");
  assert.throws(() => loadKey(undefined, file, true), /MIRA_SECRET/);
  assert.deepEqual(loadKey("x".repeat(32), file, true), loadKey("x".repeat(32), file, false), "a mesma variável abre os mesmos segredos nos dois lugares");
  assert.ok(!existsSync(join(folder, "nuvem")));
});

test("no banco o segredo fica cifrado, e a leitura comum não o entrega", async () => {
  const db = await memoryDb();
  await saveSecret(db, "llm.key", API_KEY, key);
  const row = await db.setting.findUniqueOrThrow({ where: { key: "llm.key" } });
  assert.ok(row.encrypted && !row.value.includes(API_KEY));
  assert.equal(await getSetting(db, "llm.key"), null);
  assert.equal(await readSecret(db, "llm.key", key), API_KEY);
  assert.equal(await readSecret(db, "nao.existe", key), null);
  await assert.rejects(readSecret(db, "llm.key", randomBytes(32)), UnreadableSecretError);

  await setSetting(db, "comum", "valor");
  assert.equal(await getSetting(db, "comum"), "valor");
  await db.$disconnect();
});
