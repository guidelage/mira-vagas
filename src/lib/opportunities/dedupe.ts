import { createHash } from "node:crypto";
import { normalize } from "./normalize.ts";
import type { Currency, PayPeriod } from "./types.ts";

export { normalize };

const TRACKING = /^(utm_.*|gclid|fbclid|ref|refid|trk|trackingid)$/i;

/** O mesmo anúncio com o mesmo endereço, sem rastreio, "www" ou barra no fim. */
export function canonicalUrl(raw: string | null | undefined): string | null {
  if (!raw || !URL.canParse(raw)) return null;
  const url = new URL(raw);
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  for (const name of [...url.searchParams.keys()]) if (TRACKING.test(name)) url.searchParams.delete(name);
  url.searchParams.sort();
  const query = url.searchParams.toString();
  return `https://${url.host.replace(/^www\./, "")}${url.pathname.replace(/\/+$/, "")}${query && `?${query}`}`;
}

/**
 * Pega a mesma vaga publicada em dois portais: empresa e título, sem acento nem
 * pontuação. Sem empresa (comum em freela), título igual não quer dizer nada,
 * então o endereço entra no lugar dela.
 */
export function dedupeHash({ company, title, url }: { company?: string | null; title: string; url?: string | null }): string {
  const owner = company ? normalize(company) : `url:${canonicalUrl(url) ?? ""}`;
  return createHash("sha256").update(`${owner}|${normalize(title)}`).digest("hex");
}

interface Posted {
  source: string;
  title: string;
  company: string | null;
  location: string | null;
  pay: { cents: number; currency: Currency; period: PayPeriod } | null;
  publishedAt: Date;
}

const dayOf = (date: Date) => `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;

/**
 * O mesmo anúncio publicado duas vezes pela fonte no mesmo dia, com endereços e textos um pouco
 * diferentes: título, cidade e valor iguais, sem empresa informada. Com empresa, quem barra é o
 * dedupeHash, em qualquer dia. `null` quando falta cidade ou valor: título igual sozinho pode
 * ser de dois anunciantes.
 */
export function sameDayKey({ source, title, company, location, pay, publishedAt }: Posted): string | null {
  if (company || !location || !pay) return null;
  return [source, dayOf(publishedAt), normalize(title), normalize(location), pay.cents, pay.currency, pay.period].join("|");
}
