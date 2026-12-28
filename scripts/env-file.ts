import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";

/** Troca, acrescenta ou tira (`null`) uma variável, sem mexer no resto do arquivo. */
export function withVariable(text: string, name: string, value: string | null): string {
  const lines = text.replace(/\n+$/, "").split(/\r?\n/).filter((line, at, all) => line !== "" || all.length > 1 || at > 0);
  const mine = new RegExp(`^\\s*(export\\s+)?${name}\\s*=`);
  const at = lines.findIndex((line) => mine.test(line));
  const kept = lines.filter((line) => !mine.test(line));
  if (value !== null) kept.splice(at < 0 ? kept.length : at, 0, `${name}="${value}"`);
  return kept.length > 0 ? `${kept.join("\n")}\n` : "";
}

export const readEnvFile = (file = ".env") => (existsSync(file) ? readFileSync(file, "utf8") : "");

export function saveVariable(name: string, value: string | null, file = ".env"): void {
  if (value !== null && /["\n\r$\\]/.test(value)) throw new Error(`O valor de ${name} tem um caractere que o .env não guarda bem.`);
  writeFileSync(file, withVariable(readEnvFile(file), name, value), { mode: 0o600 });
  chmodSync(file, 0o600);
}
