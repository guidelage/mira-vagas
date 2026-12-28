import { meaningful, sameWord, toolNames, words } from "./words.ts";

/*
 * Nota ATS: quanto do que o anúncio procura aparece no documento. É conta, e não
 * IA: roda no navegador a cada tecla. Requisito vale 2, título 1,5 e o resto 1.
 */

export interface Term {
  label: string;
  words: string[];
  weight: number;
}

const WEIGHT = { requirement: 2, title: 1.5, other: 1 } as const;
const MAX_OTHER = 12;

export interface AdText {
  title: string;
  company: string | null;
  location: string | null;
  description: string | null;
  /** O que a triagem separou. Pode estar em português mesmo com o anúncio em inglês. */
  requirements: readonly string[];
}

export function adTerms({ title, company, location, description, requirements }: AdText): Term[] {
  const body = `${title}\n${description ?? ""}`;
  const inAd = [...new Set(words(body))];
  const appears = (word: string) => inAd.some((other) => sameWord(word, other));
  const terms: Term[] = [];
  const add = (label: string, list: string[], weight: number) => {
    const fresh = [...new Set(list)];
    const known = terms.flatMap((term) => term.words);
    if (fresh.length === 0 || fresh.every((word) => known.some((other) => sameWord(word, other)))) return;
    terms.push({ label, words: fresh, weight });
  };

  // Só conta a parte do requisito que está no anúncio: é ela que o filtro da empresa procura.
  for (const requirement of requirements) add(requirement, meaningful(requirement).filter((word) => !description || appears(word)), WEIGHT.requirement);
  add(title, meaningful(title.replace(/\([^)]*\)/g, " ")).slice(0, 5), WEIGHT.title);

  const skip = meaningful(`${company ?? ""} ${location ?? ""}`);
  const useful = (word: string) => !skip.some((other) => sameWord(word, other));
  const others = [...tools(description ?? ""), ...repeated(description ?? "")].filter(({ word }) => useful(word));
  for (const { label, word } of others) {
    if (terms.filter(({ weight }) => weight === WEIGHT.other).length >= MAX_OTHER) break;
    add(label, [word], WEIGHT.other);
  }
  return terms;
}

/** Siglas e nomes próprios no meio da frase: SAP, PowerPoint, Excel. Anúncio todo em maiúsculas não diz nada por aqui. */
function tools(text: string): { label: string; word: string }[] {
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  const capitals = text.match(/\p{Lu}/gu)?.length ?? 0;
  if (letters === 0 || capitals / letters > 0.3) return [];
  const names = text.match(/(?<=(?:[\p{Ll},:]|(?<!\p{L})\p{Lu}+) |[(/])\p{Lu}\p{Ll}{3,}(?![\p{L}\p{N}])/gu) ?? [];
  return [...new Set([...toolNames(text), ...names])].filter((label) => meaningful(label).length > 0).map((label) => ({ label, word: label.toLowerCase() }));
}

/** O que o anúncio repete costuma ser o assunto dele. */
function repeated(text: string): { label: string; word: string }[] {
  const groups: { word: string; total: number }[] = [];
  for (const word of meaningful(text)) {
    if (word.length < 5) continue;
    const group = groups.find((candidate) => sameWord(candidate.word, word));
    if (group) group.total++;
    else groups.push({ word, total: 1 });
  }
  const original = (word: string) => text.match(/\p{L}+/gu)?.find((item) => words(item)[0] === word)?.toLowerCase() ?? word;
  return groups.filter(({ total }) => total > 1).sort((a, b) => b.total - a.total).map(({ word }) => ({ label: original(word), word }));
}

export interface Ats {
  /** 0 a 100. `null` se o anúncio não traz nada para comparar. */
  score: number | null;
  found: Term[];
  missing: Term[];
}

export function atsScore(terms: readonly Term[], text: string): Ats {
  const document = [...new Set(words(text))];
  const has = (term: Term) => term.words.filter((word) => document.some((other) => sameWord(word, other))).length >= Math.ceil(term.words.length * 0.6);
  const [found, missing] = [terms.filter(has), terms.filter((term) => !has(term))];
  const sum = (list: readonly Term[]) => list.reduce((total, { weight }) => total + weight, 0);
  return { score: terms.length === 0 ? null : Math.round((sum(found) / sum(terms)) * 100), found, missing };
}
