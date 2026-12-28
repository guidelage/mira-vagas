import type { Currency, PayPeriod, Track } from "../../src/generated/prisma/enums.ts";
import type { Regime, WorkMode } from "../../src/lib/profiles/types.ts";
import type { Refusals } from "../../src/lib/profiles/learned.ts";
import type { Http } from "./http.ts";
import type { SourceId } from "./sources.ts";

/** O que procurar, tirado do perfil. Não leva nome, currículo nem fato da pessoa. */
export interface Search {
  tracks: Track[];
  /** Cargos e serviços como a pessoa escreveu. */
  queries: string[];
  skills: string[];
  /** Vazio = qualquer um. */
  regimes: Regime[];
  workModes: WorkMode[];
  location: string | null;
  /** Em dias. `null` = sem limite. */
  maxAgeDays: number | null;
  /** Termos, níveis, lugares e pisos que a pessoa recusou. */
  refusals: Refusals;
  /** Endereços já guardados, sem rastreio. Não são lidos de novo. */
  known: string[];
}

export interface Pay {
  cents: number;
  currency: Currency;
  period: PayPeriod;
}

/** Um anúncio de qualquer fonte, no mesmo formato. */
export interface NormalizedOpportunity {
  track: Track;
  title: string;
  /** `null` se a fonte não diz ou diz "Confidencial". */
  company: string | null;
  url: string;
  publishedAt: string;
  deadline: string | null;
  description: string | null;
  /** Cidade e estado, para mostrar e para comparar com o local do perfil. */
  place: string | null;
  workMode: WorkMode | null;
  /** Só vínculo brasileiro. "Full-time" de fora não é CLT. */
  regime: Regime | null;
  /** O formato quando não há vínculo: "Tempo integral", "Contrato". */
  engagement: string | null;
  /** De onde a pessoa precisa ser, em anúncio de fora: "US only". */
  region: string | null;
  pay: Pay | null;
}

/** Credencial da própria pessoa. Só vai para o plugin que precisa dela. */
export interface Access {
  id: string;
  secret: string;
}

export interface Context {
  search: Search;
  http: Http;
  access: Access | null;
  now: Date;
  /**
   * Entrega um anúncio lido. Ele sai na hora, então o que já foi lido não se perde
   * se o tempo acabar. `details` só roda para o que interessa ao perfil, e `null`
   * deixa o anúncio para a próxima coleta.
   */
  push(ad: NormalizedOpportunity, details?: () => Promise<Partial<NormalizedOpportunity> | null>): Promise<void>;
  /** Intervalo entre chamadas, para fonte que limita visitante. */
  wait(ms: number): Promise<void>;
  /** Parte da fonte não respondeu, mas o resto vale. */
  warn(message: string): void;
}

/** Um plugin por fonte. Nenhum fala com o banco, com LLM ou com outro plugin. */
export interface CollectorPlugin {
  id: SourceId;
  collect(context: Context): Promise<void>;
}

/** O pedido que o processo do coletor recebe. */
export interface Order {
  source: SourceId;
  search: Search;
  access: Access | null;
}

/** O que ele devolve, uma linha de JSON por vez. Sem "end", ele foi interrompido. */
export type Line =
  | { type: "ad"; ad: NormalizedOpportunity; seen: number }
  | { type: "warn"; message: string }
  | { type: "end"; seen: number; error: string | null };
