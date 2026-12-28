/*
 * Prepara o banco que está em DATABASE_URL: SQLite num arquivo (padrão) ou Postgres.
 *
 *   npm run db              gera o cliente e deixa as tabelas em dia
 *   npm run db -- --gerar   só gera o cliente (roda no npm install e no build)
 *   npm run db -- --tirar-prospeccao   Postgres de antes da separação: apaga de vez as tabelas de clientes
 *   npm run db -- --nuvem   no build da Vercel: mexe nas tabelas só na publicação de produção
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { databaseUrl, providerOf } from "../src/lib/db/url.ts";

process.chdir(resolve(import.meta.dirname, ".."));
try {
  process.loadEnvFile();
} catch {
  // sem .env: vale o endereço padrão
}

const BASE = "prisma/schema.base.prisma";
const SCHEMA = "prisma/schema.prisma";
/** O banco do cliente gerado por último: ele não serve para o outro. */
const CLIENT = "src/generated/prisma/client.ts";

/** Os dois bancos usam o mesmo schema. Só esta linha muda. */
export function schemaFor(provider: "sqlite" | "postgresql", base = readFileSync(BASE, "utf8")): string {
  const notice = `// Gerado de ${BASE} por scripts/db.ts. Edite o outro.\n\n`;
  return notice + base.replace(/(datasource db \{\s*provider = )"[^"]*"/, `$1"${provider}"`);
}

function prisma(...args: string[]): void {
  const { status } = spawnSync(process.execPath, ["node_modules/prisma/build/index.js", ...args], { stdio: "inherit" });
  if (status !== 0) process.exit(status ?? 1);
}

function main() {
  const provider = providerOf(databaseUrl());
  const schema = schemaFor(provider);
  const changed = !existsSync(SCHEMA) || readFileSync(SCHEMA, "utf8") !== schema;
  if (changed) writeFileSync(SCHEMA, schema);
  if (changed || !existsSync(CLIENT)) prisma("generate");
  if (process.argv.includes("--gerar")) return;
  // Uma prévia de outro ramo não pode mudar as tabelas do banco que está no ar.
  if (process.argv.includes("--nuvem") && process.env.VERCEL_ENV !== "production") return;
  // Só quando a pessoa pede: o mesmo Postgres pode estar servindo ao Mira, que ainda usa essas tabelas.
  if (process.argv.includes("--tirar-prospeccao") && provider === "postgresql") prisma("db", "execute", "--file", "prisma/tirar-prospeccao.sql");
  // O SQLite tem histórico de migrações. No Postgres o Prisma compara
  // as tabelas com o schema e para, sem mexer em nada, se a mudança fosse perder algo. Vai
  // pela DIRECT_URL, quando ela existe (prisma.config.ts).
  if (provider === "sqlite") prisma("migrate", "deploy");
  else prisma("db", "push");
}

// import.meta.main só existe a partir do Node 24.
if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  try {
    main();
  } catch (error) {
    console.error(`\n${error instanceof Error ? error.message : error}\n`);
    process.exit(1);
  }
}
