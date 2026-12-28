import { inCloud } from "../cloud.ts";
import { isSession } from "./session.ts";

/*
 * Quem passa da porta. É o único lugar que decide, e o proxy.ts só obedece: páginas,
 * Server Actions e arquivos passam todos por aqui.
 */

export interface Visit {
  method: string;
  path: string;
  /** Cabeçalho Host, com a porta. */
  host: string | null;
  session: string | undefined;
}

/** `away`: sem senha, só este computador entra. `login`: falta a senha. `setup`: na nuvem, sem senha, ninguém entra. */
export type Decision = "pass" | "login" | "away" | "setup";

const LOCAL = /^(localhost|[\w-]+\.localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

/** O navegador pede o ícone e o manifesto sem mandar o cookie. */
const ICONS = /^\/(icon\.svg|apple-icon\.png|manifest\.webmanifest|icones\/[a-z0-9-]+\.png)$/;

/** O que abre sem sessão. A API tem porta própria: a chave do agente (lib/api/handle.ts) ou o segredo do cron (lib/cron.ts). */
function isOpen(method: string, path: string): boolean {
  if (path.startsWith("/api/")) return true;
  if (method === "GET" || method === "HEAD") return path === "/entrar" || ICONS.test(path) || path.startsWith("/_next/static/");
  // O dossiê roda isolado, sem cookie, e só sabe contar a própria visita. A página em si pede a senha: ela traz o contato da pessoa.
  return method === "POST" && (path === "/entrar/sessao" || /^\/p\/[a-z0-9-]+\/evento$/.test(path));
}

export function decide({ method, path, host, session }: Visit, password: string | null, options?: Parameters<typeof isSession>[2], cloud = inCloud()): Decision {
  // Antes de olhar o nome: na nuvem não existe "este computador", e nem a API abre sem a senha definida.
  if (password === null && cloud) return "setup";
  // Conferir o nome barra o site que aponta o próprio domínio para 127.0.0.1 e lê o MiraVagas de dentro do navegador.
  if (password === null) return LOCAL.test(host ?? "") ? "pass" : "away";
  return isOpen(method, path) || isSession(session, password, options) ? "pass" : "login";
}
