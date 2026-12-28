import type { Db } from "../db/client.ts";
import { InvalidInput, splitList } from "../profiles/input.ts";
import { getSetting, setSetting } from "../settings.ts";

/* Como a IA escreve por todos os perfis: o tom e o que ela nunca pode dizer. */

const STYLE = "writing.style";
const AVOID = "writing.avoid";
const MAX_STYLE = 400;
const MAX_ITEMS = 150;
const MAX_LENGTH = 80;

export const DEFAULT_STYLE = "Direto, com frases curtas. Sem bajulação e sem exagero.";

/** Ponto de partida: o que entrega um texto de máquina, em português e em inglês. */
export const DEFAULT_AVOID: readonly string[] = [
  "—", "espero que esteja bem", "espero que esta mensagem", "venho por meio desta", "no mundo atual", "cenário atual", "alavancar", "solução inovadora", "soluções inovadoras",
  "sinergia", "parceria de sucesso", "agregar valor", "apaixonado por", "apaixonada por", "sou proativo", "sou proativa", "vestir a camisa", "fora da caixa", "não hesite em", "fico à disposição para quaisquer",
  "I hope this message finds you well", "I hope you are doing well", "I am excited to", "I am writing to", "in today's world", "leverage", "synergy", "game-changer", "cutting-edge", "seamless",
  "passionate about", "hardworking", "dedicated professional", "proven track record", "results-driven", "look no further", "delve",
];

export interface Writing {
  style: string;
  avoid: string[];
}

export async function loadWriting(db: Db): Promise<Writing> {
  const [style, avoid] = await Promise.all([getSetting(db, STYLE), getSetting(db, AVOID)]);
  return { style: style ?? DEFAULT_STYLE, avoid: avoid === null ? [...DEFAULT_AVOID] : (JSON.parse(avoid) as string[]) };
}

export async function saveStyle(db: Db, input: unknown): Promise<void> {
  const { style } = (input ?? {}) as Record<string, unknown>;
  const text = typeof style === "string" ? style.replace(/\s+/g, " ").trim() : "";
  if (text.length > MAX_STYLE) throw new InvalidInput({ style: `Use até ${MAX_STYLE} caracteres. Agora são ${text.length}.` });
  await setSetting(db, STYLE, text);
}

export async function saveAvoid(db: Db, input: unknown): Promise<void> {
  const { avoid } = (input ?? {}) as Record<string, unknown>;
  const items = splitList(typeof avoid === "string" ? avoid : "", false);
  const long = items.find((item) => item.length > MAX_LENGTH);
  if (long) throw new InvalidInput({ avoid: `Cada item vai até ${MAX_LENGTH} caracteres. Encurte "${long.slice(0, 24)}…".` });
  if (items.length > MAX_ITEMS) throw new InvalidInput({ avoid: `Use até ${MAX_ITEMS} itens. Agora são ${items.length}.` });
  await setSetting(db, AVOID, JSON.stringify(items));
}
