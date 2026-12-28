/*
 * npm run senha              cria ou troca a senha que abre o MiraVagas em outros aparelhos
 * npm run senha -- --tirar   volta a abrir só neste computador
 */
import { resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { hashPassword, MIN_PASSWORD } from "../src/lib/access/password.ts";
import { saveVariable } from "./env-file.ts";

process.chdir(resolve(import.meta.dirname, ".."));

if (process.argv.includes("--tirar")) {
  saveVariable("MIRA_SENHA", null);
  console.log("\nSenha removida. O MiraVagas volta a abrir só neste computador quando for reiniciado.\n");
  process.exit(0);
}

// O que a pessoa digita não aparece na tela nem fica no histórico do terminal.
const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
const lines = createInterface({ input: process.stdin, output: silent, terminal: process.stdin.isTTY });
const answers = lines[Symbol.asyncIterator]();
async function ask(question: string): Promise<string> {
  process.stdout.write(question);
  const { value } = (await answers.next()) as { value?: string };
  process.stdout.write("\n");
  return (value ?? "").trim();
}

console.log("\nCom uma senha, o MiraVagas abre também no celular e em outros aparelhos da sua rede.\n");
const password = await ask(`Senha nova (pelo menos ${MIN_PASSWORD} caracteres, não aparece enquanto digita): `);
if (password.length < MIN_PASSWORD) {
  console.error("Curta demais. Nada mudou.\n");
  process.exit(1);
}
if ((await ask("De novo, para conferir: ")) !== password) {
  console.error("As duas não são iguais. Nada mudou.\n");
  process.exit(1);
}
lines.close();
saveVariable("MIRA_SENHA", hashPassword(password));
console.log("Pronto. O .env guarda só um resumo dela. Feche o MiraVagas e abra com npm start: o endereço para o celular aparece no terminal.\n");
