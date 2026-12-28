import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const VERSION = "v1";

export class UnreadableSecretError extends Error {
  override name = "UnreadableSecretError";
}

/**
 * AES-256-GCM. O contexto (o nome da configuração) entra na autenticação: um
 * valor cifrado copiado para outra linha do banco não abre.
 */
export function encrypt(text: string, key: Buffer, context: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, key, iv).setAAD(Buffer.from(context));
  const body = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return [VERSION, ...[iv, cipher.getAuthTag(), body].map((part) => part.toString("base64url"))].join(".");
}

export function decrypt(sealed: string, key: Buffer, context: string): string {
  const [version, iv = "", tag = "", body = ""] = sealed.split(".");
  try {
    if (version !== VERSION) throw new Error("versão desconhecida");
    // authTagLength fixo: sem ele o Node aceita uma etiqueta encurtada, mais fácil de forjar.
    const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(iv, "base64url"), { authTagLength: 16 })
      .setAAD(Buffer.from(context))
      .setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(body, "base64url")), decipher.final()]).toString("utf8");
  } catch (cause) {
    throw new UnreadableSecretError(
      `Não foi possível abrir "${context}". A chave de cifra mudou ou o valor foi alterado; cadastre de novo.`,
      { cause },
    );
  }
}
