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
