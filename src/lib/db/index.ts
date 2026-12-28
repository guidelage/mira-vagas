import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { createDb, type Db } from "./client";
import { databaseUrl } from "./url";

// Em desenvolvimento cada recarga reavalia este arquivo; o global evita abrir o banco de novo.
// Se o schema mudou com o MiraVagas aberto, o cliente guardado não conhece as colunas novas.
const cache = globalThis as unknown as { miraDb?: Db; miraColumns?: string };
const columns = JSON.stringify(Object.entries(Prisma).filter(([name]) => name.endsWith("ScalarFieldEnum")));
if (cache.miraColumns !== columns) cache.miraDb = undefined;
cache.miraColumns = columns;

export const db = (cache.miraDb ??= createDb(databaseUrl()));
