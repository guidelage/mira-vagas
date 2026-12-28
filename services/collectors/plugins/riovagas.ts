import { normalize } from "../../../src/lib/opportunities/dedupe.ts";
import { each, SourceError, type Http } from "../http.ts";
import { portalQueries } from "../terms.ts";
import { calm, oneLine, parseInstant, parsePay, plainText, regimeIn, workModeIn } from "../text.ts";
import type { CollectorPlugin, NormalizedOpportunity } from "../types.ts";

const HOME = "https://riovagas.com.br";
const API = `${HOME}/wp-json/wp/v2/posts`;
const PER_PAGE = "40";
/** Sem limite no perfil, a API ainda precisa de um começo. */
const DAYS = 90;

interface Post {
  link?: string;
  date?: string;
  title?: { rendered?: string };
  content?: { rendered?: string };
}

export const riovagas: CollectorPlugin = {
  id: "riovagas",
  async collect({ search, http, now, push, warn }) {
    await each(
      portalQueries(search),
      async (query) => {
        for (const ad of await readQuery(http, query, now, search.maxAgeDays ?? DAYS)) await push(ad);
      },
      warn,
      2,
    );
  },
};

/** A API do site traz o anúncio inteiro. Se ela sair do ar ou fechar, a página de busca ainda dá o resumo. */
async function readQuery(http: Http, query: string, now: Date, days: number): Promise<NormalizedOpportunity[]> {
  const after = new Date(now.getTime() - days * 86_400_000).toISOString().slice(0, 19);
  const params = new URLSearchParams({ search: query, per_page: PER_PAGE, after, _fields: "date,link,title,content" });
  try {
    const posts = await http.json<Post[]>(`${API}?${params}`);
    if (!Array.isArray(posts)) throw new SourceError("A fonte respondeu fora do formato esperado.");
    return posts.flatMap((post) => toAd({ url: post.link, date: post.date, title: post.title?.rendered, html: post.content?.rendered }, now) ?? []);
  } catch (error) {
    // Pediu para esperar: insistir por outra porta seria falta de educação.
    if (!(error instanceof SourceError) || error.status === 429) throw error;
    return readPage(await http.text(`${HOME}/?${new URLSearchParams({ s: query })}`), now);
  }
}

export function readPage(page: string, now: Date): NormalizedOpportunity[] {
  const chunks = page.split(/<article\b/).slice(1);
  if (chunks.length === 0 && !/nada encontrado|nenhum resultado|nothing found|no results|desculpe/i.test(page)) {
    throw new SourceError("A página de busca mudou e o MiraVagas não achou os anúncios nela.");
  }
  return chunks.flatMap((chunk) => {
    const item = chunk.split("</article>")[0] ?? "";
    const link = /class="entry-title"[^>]*>\s*<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/.exec(item);
    const date = /<time datetime="([^"]+)"/.exec(item)?.[1];
    const summary = [...item.matchAll(/<p>([\s\S]*?)<\/p>/g)].map(([, text]) => text).join("\n");
    return toAd({ url: link?.[1], date, title: link?.[2], html: summary }, now) ?? [];
  });
}

/** O título segue "Cargo – Setor – R$ 6.000,00 – Bairro". A empresa quase nunca aparece. */
function toAd({ url, date, title, html }: { url?: string; date?: string; title?: string; html?: string }, now: Date): NormalizedOpportunity | null {
  // A hora vem do relógio do Rio, sem dizer o fuso.
  const publishedAt = parseInstant(date && /[Z+]|-\d\d:\d\d$/.test(date.slice(10)) ? date : date && `${date}-03:00`, now);
  const text = plainText(html ?? "");
  const parts = oneLine(title ?? "").split(/\s+[–-]\s+/);
  if (!url || !publishedAt || !parts[0]) return null;
  const field = (name: string) => new RegExp(`^${name}:\\s*(.+)$`, "im").exec(text)?.[1]?.trim() ?? null;
  const city = field("Cidade");
  const place = city && !/n[ãa]o informad/i.test(city) ? city : null;
  const money = field("Sal[áa]rio") ?? parts.find((part) => /R\$/.test(part)) ?? "";
  // "Auxiliar Administrativo – Hotel": o setor ajuda a separar anúncios de mesmo cargo.
  const about = parts.slice(1).filter((part) => !/R\$|\d+ vagas?$|pretens[ãa]o|sem experi/i.test(part) && ![city, field("Bairro"), "Rio de Janeiro"].some((name) => name && normalize(part).startsWith(normalize(name))));
  return {
    track: "job",
    title: calm([parts[0], about[0]].filter(Boolean).join(", ")),
    company: null,
    url,
    publishedAt,
    deadline: null,
    description: text || null,
    place: place ? `${place.replace(/\s*[-/,]\s*RJ$/i, "")}, RJ` : "RJ",
    workMode: workModeIn(field("(?:Forma|Modalidade|Modelo) de Trabalho") ?? ""),
    regime: regimeIn(field("(?:Regime de |Tipo de )?Contrata[çc][ãa]o") ?? ""),
    engagement: null,
    region: null,
    pay: parsePay(money, "job"),
  };
}
