import { each, SourceError, type Http } from "../http.ts";
import { decode, parsePay, plainText, shorten } from "../text.ts";
import type { Access, CollectorPlugin, NormalizedOpportunity } from "../types.ts";

/*
 * Três caminhos. Com o acesso da pessoa, a API oficial. Sem ele, o feed público dos
 * grupos, e se a Reddit recusar, o Arctic Shift, um índice público de posts. Cada recusa
 * é aceita: ninguém insiste nem se passa por navegador.
 */

const TOKEN = "https://www.reddit.com/api/v1/access_token";
const API = "https://oauth.reddit.com";
const INDEX = "https://arctic-shift.photon-reddit.com/api/posts/search";
export const SUBREDDITS = ["forhire", "hiring", "AI_Agents", "freelance_forhire"] as const;
/** Um pedido só para todos os grupos: sem login a Reddit aceita cerca de um por minuto. */
const FEED = `https://www.reddit.com/r/${SUBREDDITS.join("+")}/new/.rss?limit=100`;
const INDEX_FIELDS = "id,title,selftext,created_utc,link_flair_text";
const INDEX_GAP = 1_000;

interface Post {
  title?: string;
  /** Markdown na API e no índice, HTML no feed. */
  selftext?: string;
  permalink?: string;
  created_utc?: number;
  link_flair_text?: string | null;
  stickied?: boolean;
  removed_by_category?: string | null;
}

export const reddit: CollectorPlugin = {
  id: "reddit",
  async collect({ http, access, now, push, warn, wait }) {
    const deliver = async (post: Post | undefined, subreddit: string) => {
      const ad = post && toAd(post, subreddit, now);
      if (ad) await push(ad);
    };

    if (access) {
      const token = await openAccess(http, access);
      if (!token) throw new SourceError("A Reddit recusou o acesso guardado. Confira ou remova em Conexões.");
      const read = async (name: string) => {
        const page = await http.json<{ data?: { children?: { data?: Post }[] } }>(`${API}/r/${name}/new?limit=100&raw_json=1`, { headers: { authorization: `Bearer ${token}` } });
        if (!Array.isArray(page.data?.children)) throw new SourceError("A fonte respondeu fora do formato esperado.");
        for (const { data } of page.data.children) await deliver(data, name);
      };
      return each(SUBREDDITS, read, warn, 2);
    }

    const feed = await http.text(FEED, {}, { tries: 1 }).catch(refused);
    if (typeof feed === "string" && feed.includes("<entry>")) {
      for (const { subreddit, ...post } of readFeed(feed)) await deliver(post, subreddit);
      return;
    }

    let calls = 0;
    const read = async (name: string) => {
      if (calls++ > 0) await wait(INDEX_GAP);
      const query = new URLSearchParams({ subreddit: name, limit: "100", sort: "desc", fields: INDEX_FIELDS });
      const { data } = await http.json<{ data?: (Post & { id?: string })[] | null }>(`${INDEX}?${query}`, {}, { tries: 2 });
      if (!Array.isArray(data)) throw new SourceError("A fonte respondeu fora do formato esperado.");
      for (const { id, ...post } of data) if (id) await deliver({ ...post, permalink: `/r/${name}/comments/${id}/` }, name);
    };
    const failure = await each(SUBREDDITS, read, warn, 1).then(() => null, refused);
    if (failure) throw new SourceError("A Reddit recusou a leitura sem acesso, e o índice público que a substitui não respondeu. O MiraVagas tenta de novo na próxima coleta.", failure.status);
  },
};

/** Recusa da fonte vira resposta, para seguir pelo outro caminho. Defeito continua defeito. */
function refused(error: unknown): SourceError {
  if (error instanceof SourceError) return error;
  throw error;
}

export function readFeed(feed: string): (Post & { subreddit: string })[] {
  return feed.split("<entry>").slice(1).flatMap((entry) => {
    const field = (name: string) => decode(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`).exec(entry)?.[1] ?? "").trim();
    const subreddit = /<category\b[^>]*\bterm="([^"]+)"/.exec(entry)?.[1];
    const permalink = /<link\b[^>]*\bhref="https:\/\/www\.reddit\.com(\/r\/[^"]+)"/.exec(entry)?.[1];
    const created = Date.parse(field("published") || field("updated"));
    if (!subreddit || !permalink || Number.isNaN(created)) return [];
    // O feed emenda "submitted by /u/…" e os links depois do texto.
    const selftext = /<!-- SC_OFF -->([\s\S]*?)<!-- SC_ON -->/.exec(field("content"))?.[1] ?? "";
    return [{ subreddit, title: decode(field("title")), selftext, permalink, created_utc: created / 1_000 }];
  });
}

/** O passe de uma hora que a API pede. `null` se a Reddit não reconhece o acesso. */
export async function openAccess(http: Http, { id, secret }: Access): Promise<string | null> {
  try {
    const reply = await http.json<{ access_token?: string }>(TOKEN, {
      method: "POST",
      headers: { authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`, "content-type": "application/x-www-form-urlencoded" },
      body: "grant_type=client_credentials",
    });
    return reply.access_token ?? null;
  } catch (error) {
    if (error instanceof SourceError && (error.status === 401 || error.status === 403)) return null;
    throw error;
  }
}

const TAG = /\[(hiring|task|paid|h)\]/i;
/** Quem oferece serviço, e não quem procura. */
const OFFERING = /\[(for hire|offer|fh|portfolio)\]|\bfor hire\b|\bmy portfolio\b|\bi (will|can|am a|build|help|offer)\b|\bi'm a\b|\bavailable for\b|\bhire me\b/i;
/** Fora dos grupos de contratação, pedido de ajuda só conta se fala em contratar. */
const ASKING = /\b(looking (for|to hire)|hiring|to hire|seeking|in need of|need(ing)? (a|an|someone|help)|paid (gig|project|work)|who can (build|make|help))\b/i;

export function toAd(post: Post, subreddit: string, now: Date): NormalizedOpportunity | null {
  const title = post.title?.replace(/\s+/g, " ").trim() ?? "";
  if (!title || !post.permalink || !post.created_utc || post.stickied || post.removed_by_category) return null;
  const tagged = TAG.test(title) || /hiring/i.test(post.link_flair_text ?? "");
  if (OFFERING.test(title) || (!tagged && !ASKING.test(title))) return null;
  // Em r/AI_Agents, "looking for" costuma ser dúvida. Só vale com sinal de pagamento.
  const text = plainText(post.selftext ?? "");
  if (subreddit === "AI_Agents" && !tagged && !/\b(paid|budget|rate|hire|hiring|contract|freelanc\w*)\b|[$€£]\s?\d/i.test(`${title} ${text}`)) return null;
  const clean = title.replace(new RegExp(TAG, "gi"), "").replace(/^[\s:–—|-]+/, "").trim();
  if (!clean) return null;
  const onsite = /\b(on-?site|in[- ]person|hybrid)\b/i.test(title) && !/\bremote\b/i.test(title);
  const [only] = /\b(us|usa|u\.s\.|uk|eu|canada|europe|india|australia)([- ]based)?([- ](only|residents?|citizens?))\b/i.exec(`${title} ${text.slice(0, 1_500)}`) ?? [];
  return {
    track: "gig",
    title: shorten(clean.charAt(0).toUpperCase() + clean.slice(1), 140),
    company: null,
    // Sem o título no fim: cada caminho escreve essa parte de um jeito.
    url: `https://www.reddit.com${/^\/r\/[^/]+\/comments\/\w+\//.exec(post.permalink)?.[0] ?? post.permalink}`,
    publishedAt: new Date(Math.min(post.created_utc * 1_000, now.getTime())).toISOString(),
    deadline: null,
    description: `r/${subreddit}\n\n${text}`.trim(),
    place: null,
    workMode: onsite ? "onsite" : "remote",
    regime: null,
    engagement: null,
    region: onsite ? "presencial" : (only ?? ""),
    pay: parsePay(title, "gig") ?? parsePay(text, "gig"),
  };
}
