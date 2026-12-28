import { createHash } from "node:crypto";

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

/** Sem acento, pontuação nem maiúscula. */
export const normalize = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/**
 * Pega a mesma vaga publicada em dois portais: empresa e título, sem acento nem
 * pontuação. Sem empresa (comum em freela), título igual não quer dizer nada,
 * então o endereço entra no lugar dela.
 */
export function dedupeHash({ company, title, url }: { company?: string | null; title: string; url?: string | null }): string {
  const owner = company ? normalize(company) : `url:${canonicalUrl(url) ?? ""}`;
  return createHash("sha256").update(`${owner}|${normalize(title)}`).digest("hex");
}
