/*
 * Abre o MiraVagas. `npm run dev` recarrega a cada mudança no código; `npm start` é o de uso
 * diário, mais leve, e compila sozinho quando o código mudou.
 *
 * É aqui que se decide se ele escuta a rede: só em `npm start` e com uma
 * MIRA_SENHA que valha.
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { readPassword } from "../src/lib/access/password.ts";
import { planServer } from "../src/lib/access/network.ts";

process.chdir(resolve(import.meta.dirname, ".."));
try {
  process.loadEnvFile();
} catch {
  // sem .env: só este computador, com o banco padrão
}

const NEXT = "node_modules/next/dist/bin/next";
const mode = process.argv[2] === "start" ? "start" : "dev";
const port = process.env.PORT?.trim() || "3001";

function run(...args: string[]) {
  const { status } = spawnSync(process.execPath, args, { stdio: "inherit" });
  if (status !== 0) process.exit(status ?? 1);
}

/** O que muda a compilação. O cliente do banco é gerado, então quem conta é o schema. */
const SOURCES = ["src", "services", "prisma/schema.prisma", "package-lock.json", "next.config.ts"];

function isStale(): boolean {
  if (!existsSync(".next/BUILD_ID")) return true;
  const builtAt = statSync(".next/BUILD_ID").mtimeMs;
  const newer = (path: string) => statSync(path).mtimeMs > builtAt;
  return SOURCES.some((path) =>
    statSync(path).isDirectory() ? readdirSync(path, { recursive: true, encoding: "utf8" }).some((file) => !file.startsWith("generated") && newer(join(path, file))) : newer(path),
  );
}

run("scripts/db.ts");
if (mode === "start" && isStale()) run(NEXT, "build");

const { host, addresses, problem } = planServer(mode);
console.log(`\n  Neste computador   http://localhost:${port}`);
if (host === "0.0.0.0") {
  const [first, ...others] = addresses;
  console.log(first ? `  No celular         http://${first}:${port}   (na mesma rede, com a senha)` : "  Nenhuma rede encontrada para abrir no celular.");
  for (const address of others) console.log(`                     http://${address}:${port}`);
} else if (problem) {
  console.log(`  ${problem} Por enquanto, só este computador abre o MiraVagas.`);
} else {
  console.log(readPassword().password ? "  Para abrir no celular, use npm start. O modo dev atende só este computador." : "  Para abrir no celular, crie uma senha: npm run senha");
}
console.log("");

const server = spawn(process.execPath, [NEXT, mode, "-H", host, "-p", port], { stdio: "inherit" });
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => server.kill(signal));
server.on("exit", (code) => process.exit(code ?? 0));
