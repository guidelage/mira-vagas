import type { Pay } from "./opportunities/types.ts";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "R$ 14.200", "US$ 3.800". Centavos só quando existem. */
export function money({ amount, currency }: Pick<Pay, "amount" | "currency">): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency,
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount);
}

/** "1.490,50", como a pessoa escreveria no campo de valor. */
export const typedAmount = (amount: number) => amount.toLocaleString("pt-BR", { minimumFractionDigits: Number.isInteger(amount) ? 0 : 2, maximumFractionDigits: 2 });

const PER: Record<Pay["period"], string> = { hour: "/h", month: "", year: "/ano", total: "" };

/** Valor fora do rótulo que explica o período: "US$ 70/h", "US$ 148.000/ano". Mensal e total vão puros. */
export const payRate = (pay: Pay) => money(pay) + PER[pay.period];

/** "US$ 0,0035". Uma triagem custa menos de um centavo, então abaixo de um dólar vão quatro casas. */
export function cost(usd: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "USD", minimumFractionDigits: usd > 0 && usd < 1 ? 4 : 2 }).format(usd);
}

/** "9,8 s", "1 min 38 s", "7 h" */
export function duration(ms: number): string {
  if (ms < 10_000) return `${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 }).format(ms / 1000)}\u00a0s`;
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds}\u00a0s`;
  if (seconds >= 5_400) return `${Math.round(seconds / 3_600)}\u00a0h`;
  const rest = seconds % 60;
  return `${Math.floor(seconds / 60)}\u00a0min${rest ? ` ${rest}\u00a0s` : ""}`;
}

/** "83%" */
export const percent = (part: number, whole: number) => `${Math.round((part / whole) * 100)}%`;

/** "há 40 min", "há 3 h", "há 2 dias". Com espaço inseparável: "há 11" e "h" não se separam. */
export function age(iso: string, now: string): string {
  const elapsed = Date.parse(now) - Date.parse(iso);
  if (elapsed < MINUTE) return "agora";
  if (elapsed < HOUR) return `há\u00a0${Math.floor(elapsed / MINUTE)}\u00a0min`;
  if (elapsed < DAY) return `há\u00a0${Math.floor(elapsed / HOUR)}\u00a0h`;
  const days = Math.floor(elapsed / DAY);
  return `há\u00a0${days}\u00a0${days === 1 ? "dia" : "dias"}`;
}

/** "sábado, 26 de dezembro" */
export function longDate(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long" }).format(new Date(iso));
}

/** "10 de janeiro" */
export function dayAndMonth(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long" }).format(new Date(iso));
}

/** "17 de dezembro", com o ano só quando não é o corrente. */
export function dayMonthYear(iso: string, now: string): string {
  const sameYear = new Date(iso).getFullYear() === new Date(now).getFullYear();
  return sameYear ? dayAndMonth(iso) : `${dayAndMonth(iso)} de ${new Date(iso).getFullYear()}`;
}

/** "08:13" */
export function clock(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

/** "26 de dez., 23:17" */
export function moment(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

export function integer(value: number): string {
  return new Intl.NumberFormat("pt-BR").format(value);
}
