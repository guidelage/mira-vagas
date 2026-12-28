import "server-only";
import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { COOKIES, parseSplits, parseTheme } from "./preferences";
import { InvalidInput, type Errors } from "./profiles/input";

export async function readPreferences() {
  const jar = await cookies();
  return {
    theme: parseTheme(jar.get(COOKIES.theme)?.value),
    sidebarCollapsed: jar.get(COOKIES.sidebar)?.value === "recolhida",
    splits: parseSplits(jar.get(COOKIES.split)?.value),
  };
}

export const requestTime = () => new Date().toISOString();

/** `errors` traz um recado por campo. Qualquer outra falha é lançada. */
export interface FormResult {
  errors?: Errors;
  id?: string;
}

/** Grava e atualiza a tela. */
export async function submit(write: () => Promise<string | void>): Promise<FormResult> {
  const result = await answer(write);
  if (!result.errors) refresh();
  return result;
}

/** Erro de preenchimento é resposta, não falha: volta para o campo certo. */
export async function answer(write: () => Promise<string | void>): Promise<FormResult> {
  try {
    const id = await write();
    return id ? { id } : {};
  } catch (error) {
    if (error instanceof InvalidInput) return { errors: error.fields };
    throw error;
  }
}

/** Identificador que chega em uma Server Action. O tipo declarado não garante nada. */
export function text(value: unknown): string {
  if (typeof value !== "string" || !value) throw new TypeError("Identificador inválido.");
  return value;
}
