/*
 * Exemplos para desenvolvimento. É opcional e só mexe em perfil de exemplo.
 *
 *   npm run db:seed              três perfis realistas
 *   npm run db:seed -- --pior    mais os perfis dos extremos, para conferir a tela
 *   npm run db:seed -- --limpar  tira todos os exemplos
 */
import { createDb } from "../src/lib/db/client.ts";
import { databaseUrl } from "../src/lib/db/url.ts";
import { SAMPLES, extremeSamples } from "./seed/data.ts";
import { removeSamples, seedSamples } from "./seed/samples.ts";

try {
  process.loadEnvFile();
} catch {
  // sem .env: vale o endereço padrão
}

const db = createDb(databaseUrl());
try {
  if (process.argv.includes("--limpar")) {
    console.log(`Exemplos removidos: ${await removeSamples(db)} perfis.`);
  } else {
    const samples = process.argv.includes("--pior") ? [...SAMPLES, ...extremeSamples()] : SAMPLES;
    await seedSamples(db, samples);
    console.log(`Exemplos prontos: ${samples.map(({ profile }) => profile.name).join(", ")}.`);
    console.log("O 👍/👎 e o corte dados em perfis de exemplo voltaram ao início.");
  }
} finally {
  await db.$disconnect();
}
