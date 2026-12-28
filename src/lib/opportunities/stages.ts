import type { Stage } from "../../generated/prisma/enums.ts";
import type { Currency, Opportunity, PayPeriod, Track } from "./types.ts";

/** Os trilhos da Esteira, em ordem. O que foi descartado ("dismissed") não aparece nela. */
export const STAGES = ["found", "triaged", "material_ready", "sent", "interview", "closed"] as const satisfies readonly Stage[];
export type BoardStage = (typeof STAGES)[number];

export interface BoardItem extends Opportunity {
  stage: BoardStage;
  /** Quando entrou neste trilho. */
  since: string;
}

export const nextStage = (stage: BoardStage): BoardStage | null => STAGES[STAGES.indexOf(stage) + 1] ?? null;

/** Onde a pessoa já agiu e a vez é de alguém: aqui, ficar parada é problema. */
export const IN_PROGRESS: readonly BoardStage[] = ["material_ready", "sent", "interview"];
const STALLED_DAYS = 7;

export const daysIn = ({ since }: Pick<BoardItem, "since">, now: string) =>
  Math.max(0, Math.floor((Date.parse(now) - Date.parse(since)) / 86_400_000));

export const isStalled = (item: Pick<BoardItem, "since" | "stage">, now: string) =>
  IN_PROGRESS.includes(item.stage) && daysIn(item, now) >= STALLED_DAYS;

/**
 * Antes de a pessoa agir, a maior nota primeiro, como em Vagas. Depois, quem está
 * parada há mais tempo. Fechada: a mais recente.
 */
export function railOf(items: readonly BoardItem[], stage: BoardStage): BoardItem[] {
  const oldestFirst = (a: BoardItem, b: BoardItem) => Date.parse(a.since) - Date.parse(b.since);
  const order = {
    found: (a: BoardItem, b: BoardItem) => (b.score ?? -1) - (a.score ?? -1) || oldestFirst(b, a),
    triaged: (a: BoardItem, b: BoardItem) => (b.score ?? -1) - (a.score ?? -1) || oldestFirst(b, a),
    material_ready: oldestFirst,
    sent: oldestFirst,
    interview: oldestFirst,
    closed: (a: BoardItem, b: BoardItem) => oldestFirst(b, a),
  }[stage];
  return items.filter((item) => item.stage === stage).sort(order);
}

export interface Measure {
  /** Salário de várias vagas nunca se soma: a pessoa vai ficar com uma. Projeto se soma, porque dá para fazer vários. */
  kind: "average" | "sum" | "range";
  track: Track;
  currency: Currency;
  period: PayPeriod;
  /** Média, soma ou, na faixa, o menor. */
  amount: number;
  /** O maior. `null` se é igual ao resto. */
  upTo: number | null;
}

const CURRENCIES: readonly Currency[] = ["BRL", "USD", "EUR"];
const PERIODS: readonly PayPeriod[] = ["month", "total", "year", "hour"];
/** Com menos valores que isto, e menos da metade do trilho, a média não representa ninguém. */
const ENOUGH = 3;

/**
 * O que os valores de um trilho dizem, do grupo mais comum para o mais raro. Moeda e período
 * nunca se misturam, nem vaga com freela. `gigs` diz que a pessoa está vendo só freelas: aí
 * projetos fechados viram soma. Lista vazia = pouca vaga informa o valor.
 */
export function measures(items: readonly Pick<Opportunity, "pay" | "track">[], { gigs = false } = {}): Measure[] {
  return (["job", "gig"] as const)
    .flatMap((track) => {
      const own = items.filter((item) => item.track === track);
      return CURRENCIES.flatMap((currency) =>
        PERIODS.flatMap((period) => {
          const amounts = own.flatMap(({ pay }) => (pay?.currency === currency && pay.period === period ? pay.amount : []));
          const kind: Measure["kind"] = period === "hour" ? "range" : track === "gig" && gigs && period === "total" ? "sum" : "average";
          if (amounts.length === 0 || (kind === "average" && amounts.length < ENOUGH && amounts.length * 2 < own.length)) return [];
          const sum = amounts.reduce((total, amount) => total + amount, 0);
          const [least, most] = [Math.min(...amounts), Math.max(...amounts)];
          const amount = kind === "range" ? least : kind === "sum" ? cents(sum) : Math.round(sum / amounts.length);
          return { kind, track, currency, period, amount: least === most && kind !== "sum" ? least : amount, upTo: kind !== "sum" && most > least ? most : null, count: amounts.length };
        }),
      );
    })
    .sort((a, b) => b.count - a.count)
    .map(({ kind, track, currency, period, amount, upTo }) => ({ kind, track, currency, period, amount, upTo }));
}

const cents = (amount: number) => Math.round(amount * 100) / 100;
