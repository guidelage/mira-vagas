import { createHttp, SourceError, type HttpDeps } from "../../../services/collectors/http.ts";
import { openAccess } from "../../../services/collectors/plugins/reddit.ts";
import type { Access } from "../../../services/collectors/types.ts";
import type { Db } from "../db/client.ts";
import { InvalidInput } from "../profiles/input.ts";
import { UnreadableSecretError } from "../secrets/cipher.ts";
import { deleteSettings, readSecret, saveSecret } from "../settings.ts";

/** Acesso da própria pessoa à API da Reddit. Cifrado como as chaves de IA. */
const KEY = "source.reddit.access";

export const hasRedditAccess = async (db: Db): Promise<boolean> => (await db.setting.count({ where: { key: KEY } })) > 0;

/** `null` se não há acesso ou se ele não abre mais neste computador. */
export async function loadRedditAccess(db: Db, cipherKey?: Buffer): Promise<Access | null> {
  try {
    const value = await readSecret(db, KEY, cipherKey);
    return value ? (JSON.parse(value) as Access) : null;
  } catch (error) {
    if (error instanceof UnreadableSecretError) return null;
    throw error;
  }
}

/** Confere com a Reddit antes de guardar. Se ela não responde, guarda assim mesmo: a coleta dirá. */
export async function saveRedditAccess(db: Db, input: unknown, { cipherKey, ...deps }: { cipherKey?: Buffer } & HttpDeps = {}): Promise<void> {
  const { id: rawId, secret: rawSecret } = (input ?? {}) as Record<string, unknown>;
  const read = (value: unknown) => (typeof value === "string" ? value.trim() : "");
  const [id, secret] = [read(rawId), read(rawSecret)];
  const valid = (value: string) => /^[\w-]{10,80}$/.test(value);
  const errors = {
    ...(!valid(id) && { id: "Copie o código que aparece embaixo do nome do aplicativo." }),
    ...(!valid(secret) && { secret: 'Copie o campo "secret" inteiro.' }),
  };
  if (Object.keys(errors).length > 0) throw new InvalidInput(errors);
  const refused = await openAccess(createHttp(deps), { id, secret }).then((token) => token === null, (error: unknown) => {
    if (error instanceof SourceError) return false;
    throw error;
  });
  if (refused) throw new InvalidInput({ secret: "A Reddit não reconheceu este acesso. Confira os dois campos e se o aplicativo é do tipo script." });
  await saveSecret(db, KEY, JSON.stringify({ id, secret } satisfies Access), cipherKey);
}

export const removeRedditAccess = (db: Db) => deleteSettings(db, [KEY]);
