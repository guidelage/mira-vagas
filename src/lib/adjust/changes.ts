import { normalize } from "../opportunities/normalize.ts";
import { isIn } from "../places.ts";
import { floorOf, hasTerm, LEVELS, sameFloor, type Floor, type LearnedRule, type Level } from "../profiles/learned.ts";
import { CURRENCIES } from "../profiles/input.ts";
import { MAX_AGES, REGIMES, WORK_MODES, type Currency, type ProfileRecord, type Regime, type WorkMode } from "../profiles/types.ts";

/*
 * As mudanças que o Ajustar com IA pode propor. A mesma leitura confere a resposta do modelo e o
 * que volta da tela: nada entra no perfil sem passar por readChange.
 */

export type Change =
  | { kind: "add"; value: string }
  | { kind: "drop"; value: string }
  | { kind: "block"; value: string }
  | { kind: "level"; value: Level }
  | { kind: "avoid"; value: string }
  /** Tira uma regra aprendida. `value` é o id dela. */
  | { kind: "allow"; value: string }
  | { kind: "regimes"; value: Regime[] }
  | { kind: "modes"; value: WorkMode[] }
  | { kind: "location"; value: string }
  | { kind: "floor"; period: "month" | "hour"; cents: number | null; currency: Currency }
  | { kind: "age"; value: number | null };

export interface Proposal {
  /** O pedido como a IA entendeu, em uma frase. */
  summary: string;
  changes: Change[];
  /** O que não dá para fazer com estes filtros. */
  unmet: string | null;
}

export type Adjustable = Pick<ProfileRecord, "focus" | "searchQueries" | "learned" | "regimes" | "workModes" | "location" | "salary" | "hourlyRate" | "maxAgeDays">;

const MAX_CENTS = 2_000_000_000;
export const clean = (value: unknown, max: number) => (typeof value === "string" ? value.replace(/[<>]/g, "").replace(/\s+/g, " ").trim() : "").slice(0, max).trim();
const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((item) => b.includes(item));
/** Na ordem oficial. `null` se veio algo que não existe. */
function known<T extends string>(value: unknown, options: readonly T[]): T[] | null {
  if (!Array.isArray(value) || value.some((item) => !options.includes(item as T))) return null;
  return options.filter((option) => value.includes(option));
}
const has = (rules: readonly LearnedRule[], kind: "term" | "level" | "place", value: string) => rules.some((rule) => rule.kind === kind && normalize(String(rule.value)) === normalize(value));

/** A mudança pronta para gravar, ou `null` se ela não existe, não cabe no perfil ou não muda nada. */
export function readChange(input: unknown, profile: Adjustable): Change | null {
  const raw = (typeof input === "object" && input !== null ? input : {}) as Record<string, unknown>;
  const { searchQueries, learned } = profile;
  const own = (value: string) => searchQueries.find((query) => normalize(query) === normalize(value));
  switch (raw.kind) {
    case "add": {
      const value = clean(raw.value, 60).replace(/\s*[,;]\s*/g, " ");
      return normalize(value).length > 1 && !own(value) ? { kind: "add", value } : null;
    }
    case "drop": {
      const value = own(clean(raw.value, 60));
      return value ? { kind: "drop", value } : null;
    }
    case "block": {
      const value = clean(raw.value, 60).replace(/\s*[,;]\s*/g, " ").toLocaleLowerCase("pt-BR");
      return normalize(value).length > 2 && !has(learned, "term", value) ? { kind: "block", value } : null;
    }
    case "level": {
      const value = LEVELS.find((level) => level === raw.value);
      return value && !has(learned, "level", value) ? { kind: "level", value } : null;
    }
    case "avoid": {
      const value = clean(raw.value, 80);
      return value && !has(learned, "place", value) && !(profile.location && isIn(value, profile.location)) ? { kind: "avoid", value } : null;
    }
    case "allow":
      // A lista negra vale para todos os perfis: só a pessoa mexe nela.
      return learned.some(({ id, kind }) => id === raw.value && kind !== "company") ? { kind: "allow", value: String(raw.value) } : null;
    case "regimes": {
      const value = known(raw.value, REGIMES);
      return value && profile.focus !== "gig" && !same(value, profile.regimes) ? { kind: "regimes", value } : null;
    }
    case "modes": {
      const value = known(raw.value, WORK_MODES);
      return value && !same(value, profile.workModes) ? { kind: "modes", value } : null;
    }
    case "location": {
      const value = clean(raw.value, 80);
      return value && normalize(value) !== normalize(profile.location ?? "") ? { kind: "location", value } : null;
    }
    case "floor": {
      const { period, cents } = raw;
      const currency = CURRENCIES.find((option) => option === raw.currency);
      if ((period !== "month" && period !== "hour") || !currency || (period === "month" ? profile.focus === "gig" : profile.focus === "job")) return null;
      const now = floorOf(profile, period);
      if (cents === null) return now ? { kind: "floor", period, cents, currency } : null;
      if (typeof cents !== "number" || !Number.isInteger(cents) || cents <= 0 || cents > MAX_CENTS) return null;
      const floor: Floor = { cents, currency, period };
      // O mesmo valor ainda muda algo se hoje ele só baixa a nota: o pedido é para esconder o que paga menos.
      const hides = learned.some((rule) => rule.kind === "floor" && sameFloor(rule.floor, floor));
      return sameFloor(now, floor) && hides ? null : { kind: "floor", period, cents, currency };
    }
    case "age": {
      const value = raw.value === null ? null : MAX_AGES.find((days) => days === raw.value);
      return value !== undefined && value !== profile.maxAgeDays ? { kind: "age", value } : null;
    }
    default:
      return null;
  }
}

/** O que muda uma coisa só: o segundo do mesmo tipo contradiz o primeiro. */
const SINGLE = ["regimes", "modes", "location", "age"];
const keyOf = (change: Change) => (SINGLE.includes(change.kind) ? change.kind : change.kind === "floor" ? `floor ${change.period}` : `${change.kind} ${normalize(String((change as { value: unknown }).value))}`);

export function unique(changes: readonly Change[]): Change[] {
  const seen = new Set<string>();
  return changes.filter((change) => !seen.has(keyOf(change)) && seen.add(keyOf(change)));
}

export const valuesOf = <K extends "add" | "drop" | "block" | "level" | "avoid" | "allow">(changes: readonly Change[], kind: K) =>
  changes.flatMap((change) => (change.kind === kind ? [change.value as Extract<Change, { kind: K }>["value"]] : []));

/** Como a busca fica depois das mudanças. */
export function searchAfter(queries: readonly string[], changes: readonly Change[]): string[] {
  const dropped = new Set(valuesOf(changes, "drop"));
  const left = queries.filter((query) => !dropped.has(query));
  return [...left, ...valuesOf(changes, "add").filter((value) => !left.some((query) => normalize(query) === normalize(value)))];
}

/** Um bloqueio proposto que esconderia uma busca que fica. */
export function clash(queries: readonly string[], changes: readonly Change[]): { term: string; query: string } | null {
  const left = searchAfter(queries, changes);
  for (const term of valuesOf(changes, "block")) {
    const query = left.find((one) => hasTerm(one, term));
    if (query) return { term, query };
  }
  return null;
}
