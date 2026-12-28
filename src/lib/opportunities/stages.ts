import type { Stage } from "../../generated/prisma/enums.ts";
import type { Currency, Opportunity, PayPeriod } from "./types.ts";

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

export interface Total {
  currency: Currency;
  period: PayPeriod;
  /** Soma. Valor por hora não se soma: aqui fica o menor. */
  amount: number;
  /** Só no valor por hora: o maior. */
  upTo: number | null;
}

const CURRENCIES: readonly Currency[] = ["BRL", "USD", "EUR"];
const PERIODS: readonly PayPeriod[] = ["month", "total", "year", "hour"];

/** Uma linha por moeda e período. Moedas nunca se somam, nem salário mensal com projeto fechado. */
export function totals(items: readonly Pick<Opportunity, "pay">[]): Total[] {
  return CURRENCIES.flatMap((currency) =>
    PERIODS.flatMap((period): Total[] => {
      const amounts = items.flatMap(({ pay }) => (pay?.currency === currency && pay.period === period ? pay.amount : []));
      if (amounts.length === 0) return [];
      if (period !== "hour") return [{ currency, period, amount: cents(amounts.reduce((sum, amount) => sum + amount, 0)), upTo: null }];
      const [least, most] = [Math.min(...amounts), Math.max(...amounts)];
      return [{ currency, period, amount: least, upTo: most > least ? most : null }];
    }),
  );
}

const cents = (amount: number) => Math.round(amount * 100) / 100;
