import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { inCloud } from "../cloud.ts";

/*
 * A senha que abre o MiraVagas para outros aparelhos. Vem de MIRA_SENHA, no .env: o resumo
 * que `npm run senha` grava ou o texto puro, se a pessoa preferir escrever à mão.
 */

export const MIN_PASSWORD = 8;
/** Na internet qualquer um pode tentar, e não só quem está na mesma rede. */
export const MIN_CLOUD_PASSWORD = 12;
const HASHED = /^scrypt\.([\w-]{22})\.([\w-]{43})$/;
/** Só iguala o tamanho das duas pontas quando a senha está em texto puro. */
const PLAIN = Buffer.from("mira-senha");

const derive = (password: string, salt: Buffer) => scryptSync(password.normalize("NFKC"), salt, 32);

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  return `scrypt.${salt.toString("base64url")}.${derive(password, salt).toString("base64url")}`;
}

export interface Configured {
  /** `null` = sem senha, então só este computador entra. */
  password: string | null;
  /** Por que a que está no .env não vale. */
  problem: string | null;
}

export function readPassword(value: string | undefined = process.env.MIRA_SENHA, cloud = inCloud()): Configured {
  const password = value?.trim();
  const shortest = cloud ? MIN_CLOUD_PASSWORD : MIN_PASSWORD;
  const where = cloud ? "A variável MIRA_SENHA" : "A MIRA_SENHA do .env";
  if (!password) return { password: null, problem: cloud ? "Falta a variável MIRA_SENHA, a senha para entrar." : null };
  if (password.startsWith("scrypt.") && !HASHED.test(password)) return { password: null, problem: `${where} está incompleta. ${cloud ? "Escreva a senha de novo." : "Rode npm run senha de novo."}` };
  if (password.length < shortest) return { password: null, problem: `${where} é curta demais. Use pelo menos ${shortest} caracteres.` };
  return { password, problem: null };
}

/** Leva o mesmo tempo acertando ou errando. */
export function isPassword(attempt: string, configured: string): boolean {
  const [, salt, hash] = HASHED.exec(configured) ?? [];
  if (salt && hash) return timingSafeEqual(derive(attempt, Buffer.from(salt, "base64url")), Buffer.from(hash, "base64url"));
  return timingSafeEqual(derive(attempt, PLAIN), derive(configured, PLAIN));
}
