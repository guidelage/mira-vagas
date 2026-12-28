import { aboveCutoff } from "./opportunities/select.ts";
import type { PendingReview, Today, TodayOpportunity } from "./opportunities/types.ts";

/** Quantos cabem em Hoje sem virar outra lista de tudo. */
export const SHOWN = 5;

export interface Waiting {
  /** Currículos e propostas que só saem depois de a pessoa conferir. */
  drafts: PendingReview[];
  /** Fatos que vieram do currículo e ninguém confirmou. */
  facts: number;
  /** As melhores acima do corte que ela ainda não julgou nem tem rascunho, da maior nota para a menor. */
  best: TodayOpportunity[];
}

/** O que está parado porque depende da pessoa. Só leitura: junta o que as outras telas já sabem. */
export function waitingForYou({ opportunities, pending }: Pick<Today, "opportunities" | "pending">, cutoff: number, facts: number): Waiting {
  const drafted = new Set(pending.map(({ opportunityId }) => opportunityId));
  return {
    drafts: pending,
    facts,
    best: aboveCutoff(opportunities, cutoff).filter(({ id, reach, verdict }) => reach !== "away" && verdict === null && !drafted.has(id)),
  };
}
