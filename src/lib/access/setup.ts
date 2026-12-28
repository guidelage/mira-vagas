import { loadKey } from "../secrets/key.ts";
import { databaseUrl } from "../db/url.ts";
import { inCloud } from "../cloud.ts";
import { readPassword } from "./password.ts";

/** O que falta para o MiraVagas abrir na nuvem, tudo de uma vez: cada publicação leva minutos. Vazio no computador da pessoa. */
export function cloudProblems(cloud = inCloud()): string[] {
  if (!cloud) return [];
  const problems: string[] = [];
  const { problem } = readPassword(process.env.MIRA_SENHA, true);
  if (problem) problems.push(problem);
  for (const check of [() => loadKey(process.env.MIRA_SECRET?.trim(), undefined, true), () => databaseUrl(process.env.DATABASE_URL?.trim() || undefined, true)]) {
    try {
      check();
    } catch (error) {
      problems.push(error instanceof Error ? error.message : String(error));
    }
  }
  return problems;
}
