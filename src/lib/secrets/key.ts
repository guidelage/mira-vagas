import { randomBytes, scryptSync } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { CloudSetupError, inCloud } from "../cloud.ts";

const KEY_FILE = "dados/mira.key";
export const MIN_SECRET = 32;

/**
 * Chave de 32 bytes. Vem de MIRA_SECRET ou, sem ela, de um arquivo criado na
 * primeira vez. O arquivo fica fora do banco de propósito: quem recebe uma cópia
 * só do mira.db não consegue ler as chaves de API.
 *
 * Na nuvem o disco é só leitura ou some a cada execução: uma chave criada ali
 * deixaria os segredos ilegíveis no pedido seguinte. Lá, só MIRA_SECRET serve.
 *
 * turbopackIgnore: o caminho só existe em execução; sem isso o build rastreia o projeto todo.
 */
export function loadKey(secret = process.env.MIRA_SECRET?.trim(), file = KEY_FILE, cloud = inCloud()): Buffer {
  if (secret) {
    if (secret.length < MIN_SECRET) throw new CloudSetupError(`MIRA_SECRET precisa de pelo menos ${MIN_SECRET} caracteres.`);
    return scryptSync(secret, "mira-settings", 32);
  }
  if (cloud) throw new CloudSetupError(`Falta a variável MIRA_SECRET, com pelo menos ${MIN_SECRET} caracteres aleatórios.`);
  try {
    mkdirSync(/* turbopackIgnore: true */ dirname(file), { recursive: true });
    // "wx" falha se o arquivo já existe: nunca troca uma chave em uso.
    writeFileSync(/* turbopackIgnore: true */ file, randomBytes(32).toString("base64url"), { flag: "wx", mode: 0o600 });
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    if (code === "EROFS" || code === "EACCES" || code === "EPERM") {
      throw new CloudSetupError(`O disco não deixa criar ${file}. Defina a variável MIRA_SECRET, com pelo menos ${MIN_SECRET} caracteres aleatórios.`, { cause: error });
    }
    if (code !== "EEXIST") throw error;
  }
  const key = Buffer.from(readFileSync(/* turbopackIgnore: true */ file, "utf8").trim(), "base64url");
  if (key.length !== 32) throw new Error(`${file} está corrompido: a chave precisa ter 32 bytes.`);
  return key;
}
