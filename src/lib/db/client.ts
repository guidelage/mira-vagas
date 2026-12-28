import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../generated/prisma/client.ts";
import { inCloud } from "../cloud.ts";
import { driverUrl, providerOf } from "./url.ts";

export type Db = PrismaClient;

/** Na nuvem cada cópia do MiraVagas abre as suas conexões, e o plano grátis do Supabase tem poucas. */
const CLOUD_POOL = { max: 4, idleTimeoutMillis: 10_000 };

/** O cliente gerado serve a um banco só. Trocou o endereço, rode `npm run db`. */
export const createDb = (url: string): Db =>
  new PrismaClient({
    adapter: providerOf(url) === "sqlite" ? new PrismaBetterSqlite3({ url }) : new PrismaPg({ connectionString: driverUrl(url), ...(inCloud() && CLOUD_POOL) }),
  });
