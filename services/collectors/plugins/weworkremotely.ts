import { SourceError } from "../http.ts";
import { calm, companyName, decode, oneLine, parseInstant, plainText } from "../text.ts";
import type { CollectorPlugin, NormalizedOpportunity } from "../types.ts";

/** O RSS público, com os cem anúncios mais novos de todas as áreas. */
const FEED = "https://weworkremotely.com/remote-jobs.rss";
const ENGAGEMENTS: Record<string, string> = { "full-time": "Tempo integral", "part-time": "Meio período", contract: "Contrato" };

export const weworkremotely: CollectorPlugin = {
  id: "weworkremotely",
  async collect({ http, now, push }) {
    const feed = await http.text(FEED);
    if (!feed.includes("<rss")) throw new SourceError("A fonte respondeu fora do formato esperado.");
    for (const ad of readFeed(feed, now)) await push(ad);
  },
};

export function readFeed(feed: string, now: Date): NormalizedOpportunity[] {
  return feed.split("<item>").slice(1).flatMap((item): NormalizedOpportunity[] => {
    const field = (name: string) => decode(new RegExp(`<${name}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${name}>`).exec(item)?.[1] ?? "").trim();
    const publishedAt = parseInstant(field("pubDate"), now);
    // "Empresa: Cargo". O cargo também pode ter dois-pontos.
    const [, company = "", heading = ""] = /^(.*?):\s+([\s\S]+)$/.exec(oneLine(field("title"))) ?? [];
    const url = field("guid") || field("link");
    if (!heading || !url || !publishedAt) return [];
    const type = field("type").toLowerCase();
    return [{
      track: type === "contract" ? "gig" : "job",
      title: calm(heading),
      company: companyName(company),
      url,
      publishedAt,
      deadline: parseDeadline(field("expires_at")),
      description: bodyOf(field("description"), field("skills")),
      place: null, workMode: "remote", regime: null, engagement: ENGAGEMENTS[type] ?? null,
      region: regionOf(field("region"), field("country")),
      pay: null,
    }];
  });
}

const parseDeadline = (text: string) => (Number.isNaN(Date.parse(text)) ? null : new Date(text).toISOString());

/** "Anywhere" pode vir com uma lista de países. Se o Brasil não está nela, a lista é que vale. */
function regionOf(region: string, countries: string): string {
  if (!/anywhere/i.test(region)) return region;
  return countries && !/\bbrazil\b/i.test(countries) ? countries.replace(/[^\p{L}\p{M}\s,.()'-]/gu, "").replace(/\s+/g, " ").trim() : "";
}

/** Sem a sede no começo e o "To apply" no fim, que são da fonte e não do anúncio. */
function bodyOf(html: string, skills: string): string | null {
  const text = plainText(html).replace(/^\s*Headquarters:[^\n]*\n+(URL:[^\n]*\n+)?/i, "").replace(/\n+To apply:[\s\S]*$/i, "").trim();
  return [text, skills && `Skills: ${skills}.`].filter(Boolean).join("\n\n") || null;
}
