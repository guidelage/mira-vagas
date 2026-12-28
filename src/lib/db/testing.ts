import { readdirSync, readFileSync } from "node:fs";
import { createDb, type Db } from "./client.ts";

const FOLDER = new URL("../../../prisma/migrations/", import.meta.url);

/** Nomes das migrações, da mais antiga para a mais nova. */
export const MIGRATIONS = readdirSync(FOLDER, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map(({ name }) => name)
  .sort();

export async function migrate(db: Db, names: readonly string[]): Promise<void> {
  for (const name of names) {
    const sql = readFileSync(new URL(`${name}/migration.sql`, FOLDER), "utf8");
    for (const statement of sql.split(/;\s*$/m)) if (statement.trim()) await db.$executeRawUnsafe(statement);
  }
}

/** Banco em memória com as migrações reais aplicadas. Só para teste. */
export async function memoryDb(names = MIGRATIONS): Promise<Db> {
  const db = createDb(":memory:");
  await migrate(db, names);
  return db;
}
