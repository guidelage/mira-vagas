import { createHmac, timingSafeEqual } from "node:crypto";
import { loadKey } from "../secrets/key.ts";

export const SESSION_COOKIE = "miravagas-sessao";
export const SESSION_SECONDS = 30 * 86_400;

let cached: Buffer | undefined;
const installKey = () => (cached ??= loadKey());

/** A senha entra na assinatura: trocá-la derruba quem já tinha entrado. */
const sign = (expires: string, password: string, key: Buffer) => createHmac("sha256", key).update(`sessao\0${password}\0${expires}`).digest("base64url");

/**
 * O cookie de entrada. `Lax`: abrir o MiraVagas por um link de fora já entra, e formulário de outro
 * site continua sem ele. `Secure` só em https: na rede de casa, em http, o navegador o jogaria fora.
 */
export const sessionCookie = (session: string, https: boolean) =>
  `${SESSION_COOKIE}=${session}; Path=/; Max-Age=${SESSION_SECONDS}; HttpOnly; SameSite=Lax${https ? "; Secure" : ""}`;

/** Nada fica no banco: o cookie traz o prazo e a assinatura dele. */
export function issueSession(password: string, { key = installKey(), now = Date.now() } = {}): string {
  const expires = String(now + SESSION_SECONDS * 1_000);
  return `${expires}.${sign(expires, password, key)}`;
}

export function isSession(value: string | undefined, password: string, { key = installKey(), now = Date.now() } = {}): boolean {
  const [, expires, signature] = /^(\d{13})\.([\w-]{43})$/.exec(value ?? "") ?? [];
  if (!expires || !signature || Number(expires) <= now) return false;
  return timingSafeEqual(Buffer.from(signature), Buffer.from(sign(expires, password, key)));
}
