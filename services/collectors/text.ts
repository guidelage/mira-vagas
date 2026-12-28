import type { Currency, PayPeriod, Track } from "../../src/generated/prisma/enums.ts";
import type { Regime, WorkMode } from "../../src/lib/profiles/types.ts";
import type { NormalizedOpportunity, Pay } from "./types.ts";

const NAMED: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…", bull: "•", middot: "·",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", euro: "€", pound: "£", ordm: "º", ordf: "ª", deg: "°",
};
const MARKS: Record<string, string> = { acute: "\u0301", grave: "\u0300", circ: "\u0302", tilde: "\u0303", uml: "\u0308", cedil: "\u0327" };

export const decode = (html: string) =>
  html.replace(/&(?:#x([\da-f]{1,6})|#(\d{1,7})|([a-z]+));/gi, (whole, hex: string, decimal: string, name: string) => {
    if (name) {
      const accent = /^([a-z])(acute|grave|circ|tilde|uml|cedil)$/i.exec(name);
      return accent ? (accent[1] + (MARKS[accent[2] ?? ""] ?? "")).normalize("NFC") : (NAMED[name.toLowerCase()] ?? whole);
    }
    const code = hex ? parseInt(hex, 16) : Number(decimal);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
  });

/** HTML em texto com as quebras no lugar. */
export function plainText(html: string): string {
  const text = html
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<li\b[^>]*>/gi, "\n- ")
    .replace(/<br\s*\/?>|<\/?(p|div|h[1-6]|ul|ol|tr)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, "");
  return decode(text)
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Algumas fontes tiram o HTML sem deixar espaço: "seja feliz.Somos uma rede". "Node.JS" fica como está. */
export const unglue = (text: string) => text.replace(/([a-zà-ÿ)][.!?;:])(?=[A-ZÀ-Þ][a-zà-ÿ ])/g, "$1 ");

export const oneLine = (html: string) => plainText(html).replace(/\s+/g, " ");

export function shorten(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${cut.slice(0, space > max / 2 ? space : undefined).replace(/[\s,;:.–-]+$/, "")}…`;
}

/** Palavra de até três letras costuma ser sigla, como RH e SP. Estas não são. */
const SHORT_NAMES = new Set(["rio", "são", "sul", "boa"]);
const SMALL = new Set(["de", "da", "do", "das", "dos", "e", "em", "para", "com", "a", "o", "ou", "na", "no"]);

/** "ANALISTA DE RH - SP" vira "Analista de RH - SP". Título que já tem minúscula fica como está. */
export function calm(title: string): string {
  const clean = title.replace(/\s+/g, " ").trim();
  if (/\p{Ll}/u.test(clean) || !/\p{L}{4}/u.test(clean)) return clean;
  return clean.replace(/\p{L}+/gu, (word, at: number) => {
    const lower = word.toLowerCase();
    if (at > 0 && SMALL.has(lower)) return lower;
    return word.length <= 3 && !SHORT_NAMES.has(lower) ? word : word.charAt(0) + lower.slice(1);
  });
}

const HIDDEN = /\b(confidencial|sigilos[ao]|n[ãa]o informad[ao])\b/i;
export const companyName = (name: string | null | undefined): string | null => {
  const clean = name?.replace(/\s+/g, " ").trim();
  return clean && !HIDDEN.test(clean) ? shorten(clean, 80) : null;
};

const REGIMES: Record<Regime, string> = { employee: "CLT", contractor: "PJ", temporary: "Temporário", internship: "Estágio" };
const MODES: Record<WorkMode, string | null> = { hybrid: "híbrido", onsite: "presencial", remote: null };

/** "CLT, híbrido". Remoto já aparece no lugar da cidade. */
export function formatOf(regime: Regime | null, engagement: string | null, workMode: WorkMode | null): string | null {
  const parts = [regime ? REGIMES[regime] : engagement, workMode && MODES[workMode]].filter((part) => part !== null);
  const text = parts.join(", ");
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : null;
}

/** "Remoto, US/Canada" diz de onde a pessoa precisa ser. "Worldwide" não acrescenta nada. */
export function locationOf({ workMode, place, region }: Pick<NormalizedOpportunity, "workMode" | "place" | "region">): string | null {
  if (workMode !== "remote") return place;
  const from = region?.replace(/\s+/g, " ").trim() ?? "";
  return from && !/^\W*(world ?wide|anywhere|global|all locations)\W*$/i.test(from) ? `Remoto, ${shorten(from, 60)}` : "Remoto";
}

/** Vínculo escrito em um anúncio brasileiro. */
export function regimeIn(text: string): Regime | null {
  if (/\best[áa]gi/i.test(text)) return "internship";
  if (/\btempor[áa]ri/i.test(text)) return "temporary";
  if (/\bclt\b|efetiv/i.test(text)) return "employee";
  if (/\bpj\b|pessoa jur[íi]dica|aut[ôo]nom/i.test(text)) return "contractor";
  return null;
}

export function workModeIn(text: string): WorkMode | null {
  if (/h[íi]brid|hybrid/i.test(text)) return "hybrid";
  if (/remot[oae]|home[ -]?office|teletrabalho|anywhere/i.test(text)) return "remote";
  if (/presencial|on-?site|in[- ](person|office)/i.test(text)) return "onsite";
  return null;
}

/* ---------- Datas ---------- */

/** "15/12/2026", "Hoje", "Ontem", "Há 3 dias", "Há uma hora". Sem hora na fonte, vale o meio-dia de Brasília. */
export function parseDay(text: string, now: Date): string | null {
  const date = /(\d{2})\/(\d{2})\/(\d{4})/.exec(text);
  if (date) return notAfter(new Date(`${date[3]}-${date[2]}-${date[1]}T12:00:00-03:00`), now);
  const ago = /h[áa]\s+(?:(\d+)|uma?)\s+(minuto|hora|dia|semana|m[êe]s)/i.exec(text);
  if (ago) {
    const unit = (ago[2] ?? "").toLowerCase();
    const hours = unit.startsWith("minuto") ? 0 : unit === "hora" ? 1 : unit === "dia" ? 24 : unit === "semana" ? 168 : 720;
    return new Date(now.getTime() - Number(ago[1] ?? 1) * hours * 3_600_000).toISOString();
  }
  if (/hoje|agora|instante|segundo/i.test(text)) return now.toISOString();
  return /ontem/i.test(text) ? new Date(now.getTime() - 86_400_000).toISOString() : null;
}

/** ISO válido, e nunca no futuro: algumas fontes erram o fuso. */
export function parseInstant(text: string | null | undefined, now: Date): string | null {
  return text ? notAfter(new Date(text), now) : null;
}

const notAfter = (date: Date, now: Date) => (Number.isNaN(date.getTime()) ? null : new Date(Math.min(date.getTime(), now.getTime())).toISOString());

/* ---------- Valor ---------- */

const NUMBER = String.raw`\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?`;
const MONEY = new RegExp(String.raw`(R\$|US\$|USD|EUR|BRL|\$|€)\s?(${NUMBER})\s?(k|mil)?\b|\b(${NUMBER})\s?(k)?\s?(USD|EUR|BRL|€|reais)\b`, "i");
const CURRENCIES: Record<string, Currency> = { "r$": "BRL", brl: "BRL", reais: "BRL", "€": "EUR", eur: "EUR", "us$": "USD", usd: "USD", $: "USD" };
/** Dólar de outro país não é o nosso. */
const OTHER_DOLLAR = /(?:CA|AU|NZ|SG|HK|MX|C|A)\$/;

const PERIODS: [RegExp, PayPeriod][] = [
  [/\/\s?(h|hr|hour|hora)\b|\b(per|an|por|a)\s+(hour|hora)\b|\bhourly\b/i, "hour"],
  [/\/\s?(m|mo|month|m[êe]s)\b|\b(per|a|por|ao)\s+(month|m[êe]s)\b|\bmonthly\b|\bmensa(l|is)\b/i, "month"],
  [/\/\s?(y|yr|year|ano)\b|\b(per|a|por|ao)\s+(year|ano)\b|\b(annual|annually|yearly|anual)\b/i, "year"],
];

/**
 * O primeiro valor do texto. De uma faixa fica o menor, que é o que dá para contar
 * como certo. Sem moeda, ou em moeda que o MiraVagas não guarda, devolve `null`.
 */
export function parsePay(text: string, track: Track): Pay | null {
  if (OTHER_DOLLAR.test(text)) return null;
  const found = MONEY.exec(text);
  if (!found) return null;
  const currency = CURRENCIES[(found[1] ?? found[6] ?? "").toLowerCase()];
  const digits = found[2] ?? found[4];
  if (!currency || !digits) return null;
  // "$20-30k": o "k" do fim vale para os dois.
  const after = text.slice(found.index + found[0].length, found.index + found[0].length + 40);
  const thousands = Boolean(found[3] ?? found[5]) || (Number(digits) < 1_000 && /^\s?[-–]\s?\$?€?\s?\d+(?:[.,]\d)?\s?k\b/i.test(after));
  const amount = toNumber(digits) * (thousands ? 1_000 : 1);
  if (!(amount > 0) || amount > 20_000_000) return null;
  // O período é o deste valor, e não o do próximo da lista.
  const [around = ""] = text.slice(found.index, found.index + found[0].length + 40).split(/[;|]|,\s|\s\/\s(?=[$€R])/);
  const period = PERIODS.find(([pattern]) => pattern.test(around))?.[1] ?? guess(amount, currency, track);
  // "US$ 300 por ano" é ajuda de custo, não salário.
  if ((period === "year" && amount < 5_000) || (period === "month" && amount < 100)) return null;
  return { cents: Math.round(amount * 100), currency, period };
}

/** "6.000,00", "90,000", "35,3" e "2.885,65". */
function toNumber(digits: string): number {
  const decimals = /[.,](\d{1,2})$/.exec(digits)?.[1] ?? "";
  const whole = decimals ? digits.slice(0, -decimals.length - 1) : digits;
  return Number(`${whole.replace(/\D/g, "")}.${decimals || 0}`);
}

function guess(amount: number, currency: Currency, track: Track): PayPeriod {
  if (track === "gig") return "total";
  if (currency === "BRL") return amount >= 60_000 ? "year" : amount < 150 ? "hour" : "month";
  return amount >= 15_000 ? "year" : amount < 300 ? "hour" : "month";
}
