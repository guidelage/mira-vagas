import type { Opportunity } from "./types.ts";

type Scored = Pick<Opportunity, "score">;

/** Da maior para a menor nota. Empate mantém a ordem de chegada. */
export function aboveCutoff<T extends Scored>(items: readonly T[], cutoff: number): T[] {
  return items
    .filter((item) => item.score !== null && item.score >= cutoff)
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
}

export function unscored<T extends Scored>(items: readonly T[]): T[] {
  return items.filter((item) => item.score === null);
}

export function highestScore(items: readonly Scored[]): number | null {
  return items.reduce<number | null>(
    (max, { score }) => (score !== null && (max === null || score > max) ? score : max),
    null,
  );
}

/** Quantos itens caem em cada nota, em ordem crescente de nota. */
export function stackByScore(items: readonly Scored[]): { score: number; count: number }[] {
  const counts = new Map<number, number>();
  for (const { score } of items) {
    if (score !== null) counts.set(score, (counts.get(score) ?? 0) + 1);
  }
  return [...counts].map(([score, count]) => ({ score, count })).sort((a, b) => a.score - b.score);
}

export const ORDERS = ["score", "recent", "pay"] as const;
export type Order = (typeof ORDERS)[number];
type Sortable = Pick<Opportunity, "score" | "publishedAt" | "pay">;

const CURRENCIES = ["BRL", "USD", "EUR"];
/** Horas de um mês de trabalho em tempo integral, para o valor por hora entrar na mesma fila do salário. */
const MONTH_HOURS = 160;

/** Quanto dá por mês. Projeto fechado não tem mês: fica depois dos salários. */
function monthly({ pay }: Sortable): [group: number, amount: number] {
  if (!pay) return [Infinity, 0];
  const currency = CURRENCIES.indexOf(pay.currency);
  if (pay.period === "total") return [CURRENCIES.length + currency, pay.amount];
  return [currency, { month: pay.amount, year: pay.amount / 12, hour: pay.amount * MONTH_HOURS }[pay.period]];
}

/** Maior nota, mais recente ou maior salário. Moedas não se comparam: reais, dólares e euros vêm em blocos. Sem valor vai para o fim. */
export function sortBy<T extends Sortable>(items: readonly T[], order: Order): T[] {
  const newest = (a: T, b: T) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
  if (order === "recent") return items.toSorted(newest);
  if (order === "score") return items.toSorted((a, b) => (b.score ?? -1) - (a.score ?? -1));
  return items.toSorted((a, b) => {
    const [groupA, amountA] = monthly(a);
    const [groupB, amountB] = monthly(b);
    return groupA === groupB ? amountB - amountA || newest(a, b) : groupA - groupB;
  });
}
