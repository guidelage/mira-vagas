/*
 * npm run setup   deixa o MiraVagas pronto e oferece os extras. Pode rodar de novo: não
 *                 troca o que já existe.
 *
 * Só usa o que vem no Node, porque roda antes do npm install.
 */
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { createInterface } from "node:readline/promises";

process.chdir(resolve(import.meta.dirname, ".."));

/** Linha inteira de propósito: no Windows o npm é um .cmd e precisa do shell. */
function run(command: string): void {
  const { status } = spawnSync(command, { stdio: "inherit", shell: true });
  if (status !== 0) {
    console.error(`\nParou em "${command}". Corrija o que está acima e rode npm run setup de novo.\n`);
    process.exit(status ?? 1);
  }
}

/** Sem terminal para responder, vale o padrão, que é não. */
async function yes(question: string): Promise<boolean> {
  if (!process.stdin.isTTY) return false;
  const lines = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await lines.question(`${question} (s/N) `);
  lines.close();
  return /^s/i.test(answer.trim());
}

if (!existsSync("node_modules/next")) {
  console.log("\nInstalando as dependências.\n");
  run("npm install");
}
if (!existsSync(".env")) copyFileSync(".env.example", ".env");

console.log("\nPreparando o banco.\n");
run("npm run --silent db");

console.log("");
if (await yes("Carregar três perfis de exemplo para ver as telas cheias?")) {
  run("npm run --silent db:seed");
  console.log("Para tirar os exemplos depois: npm run db:seed -- --limpar\n");
}
const phone = await yes("Abrir o MiraVagas também no celular, com senha?");
if (phone) run("npm run --silent senha");

console.log(`\nPronto. Para abrir: ${phone ? "npm start" : "npm run dev"}\n`);
