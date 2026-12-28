import type { Currency, FactCategory, Focus, Track } from "../../generated/prisma/enums.ts";
import type { LearnedRule } from "./learned.ts";

export type { Currency, FactCategory, Focus };

/** Idades máximas que a tela oferece, em dias. Sem limite é `null`. */
export const MAX_AGES = [7, 14, 30] as const;

export const FOCUSES = ["job", "gig", "both"] as const satisfies readonly Focus[];
/** O que entra nas telas e na coleta. */
export const tracksOf = (focus: Focus): Track[] => (focus === "both" ? ["job", "gig"] : [focus]);

/** Vínculos e modalidades de qualquer profissão. O banco guarda o código; o texto é da tela. Freela não é vínculo: é foco. */
export const REGIMES = ["employee", "contractor", "temporary", "internship"] as const;
export const WORK_MODES = ["remote", "hybrid", "onsite"] as const;
export type Regime = (typeof REGIMES)[number];
export type WorkMode = (typeof WORK_MODES)[number];

export interface Amount {
  amount: number;
  currency: Currency;
}

export interface ProfileSummary {
  id: string;
  name: string;
  focus: Focus;
  cutoff: number;
  /** Criado pelo seed: a tela avisa que é exemplo. */
  sample: boolean;
}

/** Fato do Fact Bank. É a única fonte do que o currículo e a proposta afirmam. */
export interface Fact {
  id: string;
  category: FactCategory;
  claim: string;
  detail: string;
  metric: string | null;
  organization: string | null;
  /** "2019" ou "2019-03". Só o início = continua até hoje. */
  start: string | null;
  end: string | null;
  /** Endereço ou documento onde dá para conferir. */
  origin: string | null;
  /** `null` = extraído e ainda não conferido pela pessoa. */
  verifiedAt: string | null;
}

/** O prontuário inteiro. */
export interface ProfileRecord extends ProfileSummary {
  headline: string | null;
  baseResume: string | null;
  skills: string[];
  searchQueries: string[];
  dealbreakers: string[];
  /** Vazio = qualquer um. */
  regimes: Regime[];
  workModes: WorkMode[];
  location: string | null;
  defaultCurrency: Currency;
  /** Mínimos aceitos: por mês e por hora. */
  salary: Amount | null;
  hourlyRate: Amount | null;
  /** Anúncio publicado há mais dias que isto não entra. `null` = sem limite. */
  maxAgeDays: number | null;
  /** O que os 👎 ensinaram e ainda vale. */
  learned: LearnedRule[];
  facts: Fact[];
  /** A última leitura do currículo pela IA: em andamento, ou por que não deu certo. */
  reading: { running: boolean; error: string | null };
  /** O que vai junto se o perfil for apagado. */
  attached: { opportunities: number; materials: number };
}

/** Partes do prontuário que se editam em separado. */
export type Section = "identity" | "terms" | "search" | "resume";
