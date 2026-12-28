import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { CloudSetupError, inCloud } from "../cloud.ts";

const DEFAULT_URL = "file:./dados/mira.db";

export const providerOf = (url: string): "sqlite" | "postgresql" => (/^postgres(ql)?:\/\//.test(url) ? "postgresql" : "sqlite");

/** Endereço do banco. No SQLite cria a pasta do arquivo, porque ele não cria. */
export function databaseUrl(url = process.env.DATABASE_URL?.trim() || DEFAULT_URL, cloud = inCloud()): string {
  if (providerOf(url) === "postgresql") return url;
  // O endereço tem senha: não vai para a mensagem.
  if (!url.startsWith("file:")) throw new Error('DATABASE_URL precisa começar com "file:" (SQLite) ou "postgresql://" (Postgres, Supabase).');
  if (cloud) throw new CloudSetupError("Na nuvem o disco não guarda nada: defina DATABASE_URL com um Postgres, como o do Supabase.");
  mkdirSync(dirname(url.slice("file:".length)), { recursive: true });
  return url;
}

/**
 * Por onde se mexe nas tabelas. O pooler de transações do Supabase (porta 6543), que é
 * o certo para o MiraVagas em execução, não aceita o que o Prisma faz ao criar tabela.
 */
export function migrationUrl(direct = process.env.DIRECT_URL?.trim(), url = databaseUrl()): string {
  if (!direct || providerOf(url) === "sqlite") return url;
  if (providerOf(direct) !== "postgresql") throw new Error('DIRECT_URL precisa começar com "postgresql://".');
  return direct;
}

/** Nome sem ponto é de contêiner na mesma máquina: "db", "postgres". */
const NEARBY = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|[^.]+)$/;

/**
 * O endereço como o driver precisa. Fora desta máquina a conexão é sempre cifrada, mesmo
 * que a pessoa cole o endereço do Supabase como ele vem. "require" vale como no psql: o
 * driver a leria como "verify-full" e recusaria o certificado do Supabase, que é de
 * autoridade própria. Quem escreveu outro sslmode fica com ele.
 */
export function driverUrl(url: string): string {
  const [address = "", search = ""] = url.split("?", 2);
  const host = /@([^/@]*?)(?::\d+)?(?:\/|$)/.exec(address)?.[1] ?? "";
  const params = new URLSearchParams(search);
  const mode = params.get("sslmode");
  if (mode === null && NEARBY.test(host)) return url;
  if (mode === null) params.set("sslmode", "require");
  if (params.get("sslmode") !== "require" || params.has("uselibpqcompat")) return url;
  params.set("uselibpqcompat", "true");
  return `${address}?${params}`;
}
