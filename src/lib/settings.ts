import type { Db } from "./db/client.ts";
import { decrypt, encrypt } from "./secrets/cipher.ts";
import { loadKey } from "./secrets/key.ts";

/** Configuração comum. Nunca devolve um valor cifrado: para isso existe readSecret. */
export async function getSetting(db: Db, key: string): Promise<string | null> {
  const row = await db.setting.findUnique({ where: { key } });
  return row && !row.encrypted ? row.value : null;
}

export async function setSetting(db: Db, key: string, value: string): Promise<void> {
  await write(db, key, value, false);
}

/** Chave de API e afins. Vai cifrada para o banco. */
export async function saveSecret(db: Db, key: string, value: string, cipherKey = loadKey()): Promise<void> {
  await write(db, key, encrypt(value, cipherKey, key), true);
}

/** `null` quando não há nada guardado. Lança UnreadableSecretError quando há, mas não abre. */
export async function readSecret(db: Db, key: string, cipherKey = loadKey()): Promise<string | null> {
  const row = await db.setting.findUnique({ where: { key } });
  return row?.encrypted ? decrypt(row.value, cipherKey, key) : null;
}

async function write(db: Db, key: string, value: string, encrypted: boolean) {
  await db.setting.upsert({ where: { key }, create: { key, value, encrypted }, update: { value, encrypted } });
}

export async function deleteSettings(db: Db, keys: readonly string[]): Promise<void> {
  await db.setting.deleteMany({ where: { key: { in: [...keys] } } });
}
