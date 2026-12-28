import { defineConfig } from "prisma/config";
import { migrationUrl } from "./src/lib/db/url.ts";

try {
  process.loadEnvFile();
} catch {
  // sem .env: vale o endereço padrão
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "node prisma/seed.ts" },
  // Desde o Prisma 7 a conexão direta mora aqui, e não no schema. Em execução vale DATABASE_URL (lib/db/client.ts).
  datasource: { url: migrationUrl() },
});
