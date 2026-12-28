import type { Reach } from "./reach.ts";
import type { Currency, FeedbackReason, MaterialKind, PayPeriod, Track } from "../../generated/prisma/enums.ts";

export type { Currency, FeedbackReason, MaterialKind, PayPeriod, Track };

export interface Pay {
  amount: number;
  currency: Currency;
  period: PayPeriod;
}

/** Um requisito e o fato do Fact Bank que o comprova. Sem fato, `null`. */
export interface Evidence {
  requirement: string;
  fact: string | null;
  /** O fato veio do currículo e a pessoa ainda não conferiu. */
  unverified?: boolean;
}

/** Registro da triagem: toda chamada de LLM mostra o que custou. */
export interface TriageRun {
  at: string;
  tokens: number;
  costUSD: number;
  model: string;
  /** A primeira IA da ordem não atendeu, e esta deu a nota no lugar dela. */
  fallback: boolean;
}

export type Verdict = { vote: "up" } | { vote: "down"; reason: FeedbackReason | null };

/** Vaga ou freela como a tela lê. Nunca se distinguem por cor, só por palavra. */
export interface Opportunity {
  id: string;
  track: Track;
  title: string;
  company: string | null;
  location: string;
  engagement: string;
  pay: Pay | null;
  source: string;
  url: string | null;
  publishedAt: string;
  deadline: string | null;
  /** 0 a 100, ou `null` enquanto a triagem não rodou. */
  score: number | null;
  /** O começo do texto do anúncio, para quem ainda não tem nota. */
  excerpt: string | null;
  evidence: Evidence[];
  redFlags: string[];
  triage: TriageRun | null;
  /** As peças que já existem para ela, da mais nova para a mais antiga. */
  materials: MaterialKind[];
  verdict: Verdict | null;
}

/** Currículo ou proposta que só sai depois de a pessoa revisar. */
export interface PendingReview {
  id: string;
  opportunityId: string;
  track: Track;
  kind: Exclude<MaterialKind, "dossier">;
  title: string;
  status: string;
  updatedAt: string;
  /** Cada frase que afirma algo sobre a pessoa, com o fato que a sustenta. */
  sentences: Evidence[];
}

export interface TodayOpportunity extends Opportunity {
  reach: Reach;
}

export interface Today {
  opportunities: TodayOpportunity[];
  /** Guardadas e fora da lista: por uma regra do perfil, e por serem antigas demais. */
  refused: number;
  old: number;
  pending: PendingReview[];
  /** O perfil diz onde a pessoa mora? E, se não diz, o que o currículo sugere. */
  place: { known: boolean; suggestion: string | null };
  /** Falso em perfil que não aceita trabalho remoto. */
  acceptsRemote: boolean;
}
