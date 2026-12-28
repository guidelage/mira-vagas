import "server-only";
import { createDb, type Db } from "./client";
import { databaseUrl } from "./url";

// Em desenvolvimento cada recarga reavalia este arquivo; o global evita abrir o banco de novo.
const cache = globalThis as unknown as { miraDb?: Db };

export const db = (cache.miraDb ??= createDb(databaseUrl()));
