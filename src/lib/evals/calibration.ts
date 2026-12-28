import type { Db } from "../db/client.ts";

/** Um 👍/👎 e a nota que a IA tinha dado quando a pessoa julgou. */
export interface Judged {
  score: number;
  up: boolean;
  source: string;
}

export interface Rate {
  up: number;
  total: number;
  /** Nota média de quem está no grupo. */
  mean: number;
}

export interface Band extends Rate {
  from: number;
  to: number;
}

/** O retorno do perfil. `unscored` conta o que foi julgado sem nota: não mede a IA. */
export async function loadJudged(db: Db, profileId: string): Promise<{ judged: Judged[]; unscored: number }> {
  const rows = await db.feedbackEval.findMany({
    where: { opportunity: { profileId } },
    select: { vote: true, score: true, triageLog: { select: { score: true } }, opportunity: { select: { score: true, source: true } } },
  });
  const judged = rows.flatMap(({ vote, score: seen, triageLog, opportunity }) => {
    const score = seen ?? triageLog?.score ?? opportunity.score;
    return score === null ? [] : [{ score, up: vote === "up", source: opportunity.source }];
  });
  return { judged, unscored: rows.length - judged.length };
}

function rate(items: readonly Judged[]): Rate {
  const sum = items.reduce((total, { score }) => total + score, 0);
  return { up: items.filter(({ up }) => up).length, total: items.length, mean: items.length ? Math.round(sum / items.length) : 0 };
}

/** De dez em dez, só as faixas com voto. O 100 entra na última. */
export function byBand(judged: readonly Judged[]): Band[] {
  return Array.from({ length: 10 }, (_, i) => i * 10).flatMap((from) => {
    const to = from === 90 ? 100 : from + 9;
    const items = judged.filter(({ score }) => score >= from && score <= to);
    return items.length ? [{ from, to, ...rate(items) }] : [];
  });
}

/** Da fonte com mais votos para a com menos. */
export function bySource(judged: readonly Judged[]): (Rate & { source: string })[] {
  return [...new Set(judged.map(({ source }) => source))]
    .map((source) => ({ source, ...rate(judged.filter((item) => item.source === source)) }))
    .sort((a, b) => b.total - a.total || a.source.localeCompare(b.source, "pt-BR"));
}

/** Precisão é o que a pessoa aprovou do que o MiraVagas recomendou, isto é, do corte para cima. */
export const aroundCutoff = (judged: readonly Judged[], cutoff: number) => ({
  above: rate(judged.filter(({ score }) => score >= cutoff)),
  below: rate(judged.filter(({ score }) => score < cutoff)),
});
