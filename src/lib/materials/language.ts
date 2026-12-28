import { EN_WORDS, PT_WORDS, words } from "./words.ts";

export type Language = "pt" | "en";

/** O idioma do anúncio, pelas palavrinhas que toda frase tem. Empate ou texto curto demais: português. */
export function detectLanguage(text: string): Language {
  const all = words(text);
  const count = (list: ReadonlySet<string>, other: ReadonlySet<string>) => all.filter((word) => list.has(word) && !other.has(word)).length;
  return count(EN_WORDS, PT_WORDS) > count(PT_WORDS, EN_WORDS) ? "en" : "pt";
}
