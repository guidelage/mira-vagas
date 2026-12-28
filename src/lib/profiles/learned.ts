import { GENERIC } from "../../../services/collectors/terms.ts";
import { workModeIn } from "../../../services/collectors/text.ts";
import { normalize } from "../opportunities/normalize.ts";
import type { FeedbackReason, Opportunity, Pay } from "../opportunities/types.ts";
import { cityOf, isIn } from "../places.ts";
import type { Amount, Currency, ProfileRecord, WorkMode } from "./types.ts";

/*
 * O que os votos ensinam. Um 👎 sugere uma regra, a pessoa confirma, e a regra vale na
 * lista, na coleta e na triagem. Nada aqui usa IA nem apaga anúncio: quem esconde é a
 * leitura, então tirar a regra traz tudo de volta.
 */

export const LEVELS = ["internship", "apprentice", "junior", "mid", "senior", "coordination", "management"] as const;
export type Level = (typeof LEVELS)[number];
export const LEVEL_NAMES: Record<Level, string> = {
  internship: "Estágio", apprentice: "Aprendiz", junior: "Júnior", mid: "Pleno", senior: "Sênior", coordination: "Coordenação", management: "Gerência",
};

/** Como cada nível aparece no título, já sem acento. "Product Manager" é cargo, não gerência. */
const LEVEL_WORDS: Record<Level, RegExp> = {
  internship: /\b(estagi\w*|intern|internship)\b/,
  apprentice: /\b(aprendiz\w*|apprentice)\b/,
  junior: /\b(junior|juniores|jr)\b/,
  mid: /\b(pleno|pl|mid level)\b/,
  senior: /\b(senior|seniores|sr)\b/,
  coordination: /\b(coordenad\w*|coordenacao|supervis\w*|encarregad\w*|coordinator|(tech|team) lead)\b/,
  management: /\b(gerente|gerentes|gerencia|diretor|diretora|diretoria|head of|director)\b/,
};

/** Piso abaixo do qual o anúncio não serve. O de projeto fechado só existe como regra aprendida. */
export interface Floor {
  cents: number;
  currency: Currency;
  period: "month" | "hour" | "total";
}

/** Um termo que saiu da busca para um bloqueio poder valer, e o lugar que ele tinha nela. */
export interface Removed {
  query: string;
  at: number;
}

export type LearnedRule = {
  id: string;
  at: string;
  /** O anúncio que recebeu o 👎. Ele continua na lista, com o Desfazer. Sem `id`, a regra veio de Ajustar com IA. */
  from: { id: string; title: string };
} & (
  | { kind: "term"; value: string; removed?: Removed[] }
  | { kind: "level"; value: Level }
  | { kind: "place"; value: string }
  | { kind: "remote"; before: WorkMode[] }
  | { kind: "floor"; floor: Floor; before: Floor | null }
  | { kind: "company"; value: string }
);

/** O que não serve, sem dizer de quem: é isto que o coletor recebe. */
export interface Refusals {
  terms: string[];
  levels: Level[];
  places: string[];
  floors: Floor[];
}

type Minimums = Pick<ProfileRecord, "salary" | "hourlyRate">;

const toFloor = (amount: Amount | null, period: Floor["period"]): Floor[] => (amount ? [{ cents: Math.round(amount.amount * 100), currency: amount.currency, period }] : []);
export const floorOf = ({ salary, hourlyRate }: Minimums, period: Floor["period"]): Floor | null =>
  (period === "month" ? toFloor(salary, period) : period === "hour" ? toFloor(hourlyRate, period) : [])[0] ?? null;

export const minimumsOf = (profile: Minimums): Floor[] => (["month", "hour"] as const).flatMap((period) => floorOf(profile, period) ?? []);

export const sameFloor = (a: Floor | null, b: Floor | null) => a?.cents === b?.cents && a?.currency === b?.currency && a?.period === b?.period;

/**
 * As regras que ainda valem. Quem mudou o salário mínimo ou a modalidade à mão em Perfis
 * já decidiu outra coisa, e a regra antiga sai da lista.
 */
export function current(rules: readonly LearnedRule[], profile: Minimums & Pick<ProfileRecord, "workModes">, blocked: (company: string) => boolean): LearnedRule[] {
  const lastTotal = rules.findLast((rule) => rule.kind === "floor" && rule.floor.period === "total");
  return rules.filter((rule) => {
    if (rule.kind === "company") return blocked(rule.value);
    if (rule.kind === "remote") return profile.workModes.length === 1 && profile.workModes[0] === "remote";
    if (rule.kind !== "floor") return true;
    return rule.floor.period === "total" ? rule === lastTotal : sameFloor(rule.floor, floorOf(profile, rule.floor.period));
  });
}

/**
 * O que ainda faz sentido guardar: as regras que valem e os pisos que o de agora substituiu, que
 * voltam se ele sair. O resto a pessoa já trocou à mão, e nada fica no banco sem aparecer em Perfis.
 */
export function prune(rules: readonly LearnedRule[], valid: readonly LearnedRule[]): LearnedRule[] {
  const ids = new Set(valid.map(({ id }) => id));
  const floors = new Set(valid.flatMap((rule) => (rule.kind === "floor" ? rule.floor.period : [])));
  return rules.filter((rule) => ids.has(rule.id) || (rule.kind === "floor" && floors.has(rule.floor.period)));
}

/**
 * Só o que a pessoa confirmou depois de um voto esconde anúncio. O mínimo que ela escreveu
 * em Perfis continua baixando a nota, como sempre: sumir com vaga é decisão à parte.
 */
export function refusalsOf(learned: readonly LearnedRule[]): Refusals {
  const of = <K extends LearnedRule["kind"]>(kind: K) => learned.filter((rule): rule is Extract<LearnedRule, { kind: K }> => rule.kind === kind);
  return {
    terms: of("term").map(({ value }) => value),
    levels: of("level").map(({ value }) => value),
    places: of("place").map(({ value }) => value),
    floors: of("floor").map(({ floor }) => floor),
  };
}

/** O começo comum de "administrativo", "administrativa" e "administrativos". */
const fold = (word: string) => (word.length > 4 ? word.replace(/s$/, "").replace(/[aeo]$/, "") : word);
const folded = (text: string) => ` ${normalize(text).split(" ").map(fold).join(" ")} `;

/** O termo inteiro, na ordem, em qualquer gênero e número. */
export const hasTerm = (text: string, term: string) => normalize(term) !== "" && folded(text).includes(folded(term));

/** Os níveis citados no título. O estágio também aparece no vínculo. */
export function levelsIn({ title, engagement }: Pick<Listing, "title" | "engagement">): Level[] {
  const text = normalize(title);
  return LEVELS.filter((level) => LEVEL_WORDS[level].test(text) || (level === "internship" && /^est[áa]gi/i.test(engagement ?? "")));
}

export interface Listing {
  title: string;
  location: string | null;
  engagement: string | null;
  pay: Pay | null;
}

/** O piso que o anúncio não alcança. Só compara a mesma moeda no mesmo período; ano vira mês. */
export function belowFloor(pay: Pay | null, floors: readonly Floor[]): Floor | null {
  if (!pay) return null;
  const [amount, period] = pay.period === "year" ? [pay.amount / 12, "month"] : [pay.amount, pay.period];
  return floors.find((floor) => floor.period === period && floor.currency === pay.currency && Math.round(amount * 100) < floor.cents) ?? null;
}

/** Por que o anúncio não serve, ou `null`. O que ele não diz nunca o elimina. */
export function refusedBy({ terms, levels, places, floors }: Refusals, ad: Listing): "term" | "level" | "place" | "floor" | null {
  if (terms.some((term) => hasTerm(ad.title, term))) return "term";
  const cited = levels.length > 0 ? levelsIn(ad) : [];
  // "Júnior ou Pleno" ainda serve a quem só recusou Júnior.
  if (cited.length > 0 && cited.every((level) => levels.includes(level))) return "level";
  const remote = workModeIn(`${ad.location ?? ""} ${ad.engagement ?? ""}`) === "remote";
  if (ad.location && !remote && places.some((place) => isIn(place, ad.location ?? ""))) return "place";
  return belowFloor(ad.pay, floors) ? "floor" : null;
}

/** As mesmas regras em palavras, para a triagem pegar o caso parecido que o filtro não vê. */
export const inWords = (rules: readonly LearnedRule[]): string[] =>
  rules.flatMap((rule) =>
    rule.kind === "term" ? `Cargo de ${rule.value}` : rule.kind === "level" ? `Vaga de nível ${LEVEL_NAMES[rule.value]}` : rule.kind === "place" ? `Trabalho presencial ou híbrido em ${rule.value}` : [],
  );

/* ---------- O que sugerir ---------- */

/** As buscas da própria pessoa que o termo esconderia. */
export const ownSearches = (term: string, queries: readonly string[]): string[] => queries.filter((query) => hasTerm(query, term));

/** Tira da busca o que os termos esconderiam. Cada busca fica anotada no primeiro termo que a alcança. */
export function dropSearches(queries: readonly string[], terms: readonly string[]): { left: string[]; removed: Removed[][] } {
  const removed: Removed[][] = terms.map(() => []);
  const left = queries.filter((query, at) => {
    const owner = removed[terms.findIndex((term) => hasTerm(query, term))];
    owner?.push({ query, at });
    return !owner;
  });
  return { left, removed };
}

/** Devolve cada busca ao lugar que tinha. A que já voltou à mão não se repete. */
export function giveBack(queries: readonly string[], removed: readonly Removed[]): string[] {
  const result = [...queries];
  for (const { query, at } of removed.toSorted((a, b) => a.at - b.at)) {
    if (!result.some((other) => normalize(other) === normalize(query))) result.splice(at, 0, query);
  }
  return result;
}

const LEVEL = (word: string) => LEVELS.some((level) => LEVEL_WORDS[level].test(word));
const LINKS = new Set("de da do das dos e em para com a o as os na no of and for in to the".split(" "));

/** Tira da ponta o que não diz nada: "para", "de", "vaga", "2". */
function trim(words: string[], idle: (word: string) => boolean): string[] {
  const from = words.findIndex((word) => !idle(normalize(word)));
  return from < 0 ? [] : words.slice(from, words.findLastIndex((word) => !idle(normalize(word))) + 1);
}
const noise = (word: string) => word === "" || LINKS.has(word) || /^(vagas?|\d+|i{1,3}|urgente|contrata)$/.test(word);

/**
 * O núcleo do cargo. "Auxiliar Administrativo, Restaurante" sugere "auxiliar administrativo",
 * "administrativo" e "restaurante". O que esconderia uma busca da pessoa vem por último.
 */
export function suggestTerms(title: string, queries: readonly string[]): string[] {
  const parts = title
    .split(/[,;:|/()[\]–—]|\s-\s/)
    .map((part) => trim(part.split(/\s+/).filter((word) => !LEVEL(normalize(word)) || /^(coordenad|supervis|gerente|diretor)/.test(normalize(word))), noise).slice(0, 5))
    .filter((words) => words.join("").length > 2);
  const [role = [], ...rest] = parts;
  const area = trim(role, (word) => noise(word) || GENERIC.has(word));
  const seen = new Set<string>();
  const terms = [role, area, ...rest.filter((words) => words.length <= 3)]
    .map((words) => words.join(" ").toLocaleLowerCase("pt-BR"))
    .filter((term) => {
      const key = normalize(term);
      return key.length > 2 && !GENERIC.has(key) && !seen.has(key) && seen.add(key);
    });
  const conflicts = (term: string) => ownSearches(term, queries).length > 0;
  return [...terms.filter((term) => !conflicts(term)), ...terms.filter(conflicts)].slice(0, 3);
}

/** O próximo valor redondo acima do que o anúncio paga: 1.894 vira 2.000. */
export function nextFloor(amount: number): number {
  const step = amount < 100 ? 5 : amount < 1_000 ? 50 : amount < 10_000 ? 500 : 1_000;
  return (Math.floor(amount / step) + 1) * step;
}

export type Suggestion =
  | { kind: "terms"; options: string[] }
  | { kind: "floor"; amount: number; currency: Currency; period: Floor["period"]; now: Floor | null }
  | { kind: "levels"; found: Level[] }
  | { kind: "place"; city: string | null; remote: boolean }
  | { kind: "company"; value: string };

export type LearningProfile = Pick<ProfileRecord, "searchQueries" | "location" | "workModes" | "salary" | "hourlyRate" | "learned">;

/** A regra que o 👎 sugere. `null` quando o anúncio não dá pista: o voto já ensina a IA. */
export function suggest(ad: Pick<Opportunity, "title" | "company" | "location" | "engagement" | "pay">, reason: FeedbackReason, profile: LearningProfile): Suggestion | null {
  switch (reason) {
    case "out_of_area":
      return { kind: "terms", options: suggestTerms(ad.title, profile.searchQueries) };
    case "low_pay": {
      if (!ad.pay) return null;
      const period = ad.pay.period === "year" ? "month" : ad.pay.period;
      const now = floorOf(profile, period) ?? profile.learned.flatMap((rule) => (rule.kind === "floor" && rule.floor.period === period ? rule.floor : [])).at(-1) ?? null;
      const amount = nextFloor(ad.pay.period === "year" ? ad.pay.amount / 12 : ad.pay.amount);
      return { kind: "floor", amount, currency: ad.pay.currency, period, now };
    }
    case "seniority":
      return { kind: "levels", found: levelsIn(ad) };
    case "location": {
      const remote = workModeIn(`${ad.location} ${ad.engagement}`) === "remote";
      const city = remote || /n[ãa]o informado/i.test(ad.location) ? null : cityOf(ad.location);
      const own = city !== null && profile.location !== null && isIn(city, profile.location);
      const onlyRemote = profile.workModes.length === 1 && profile.workModes[0] === "remote";
      return (city && !own) || (!remote && !onlyRemote) ? { kind: "place", city: own ? null : city, remote: !remote && !onlyRemote } : null;
    }
    case "scam":
      return ad.company ? { kind: "company", value: ad.company } : null;
  }
}
