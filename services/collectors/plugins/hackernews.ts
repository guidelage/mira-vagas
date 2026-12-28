import type { Track } from "../../../src/generated/prisma/enums.ts";
import { SourceError } from "../http.ts";
import { companyName, oneLine, parseInstant, parsePay, plainText, shorten, workModeIn } from "../text.ts";
import type { CollectorPlugin, NormalizedOpportunity } from "../types.ts";

const API = "https://hn.algolia.com/api/v1/search_by_date";
/** O tópico é mensal. Se o do mês atrasar, o anterior ainda vale; mais velho, não. */
const MAX_AGE = 40 * 86_400_000;

interface Hit {
  objectID?: string;
  title?: string;
  parent_id?: number;
  comment_text?: string;
  created_at?: string;
}

export const hackernews: CollectorPlugin = {
  id: "hackernews",
  async collect({ search, http, now, push }) {
    const threads = await read(`${API}?tags=story,author_whoishiring&hitsPerPage=12`);
    const recent = threads.filter(({ created_at }) => now.getTime() - Date.parse(created_at ?? "") < MAX_AGE);
    const newest = (title: RegExp) => recent.find((thread) => title.test(thread.title ?? ""))?.objectID;
    const hiring = newest(/who is hiring/i);
    const freelance = search.tracks.includes("gig") ? newest(/seeking freelancer/i) : undefined;
    if (!hiring && !freelance) throw new SourceError("O tópico de vagas deste mês ainda não foi aberto.");
    for (const [id, toAd] of [[hiring, readHiring], [freelance, readFreelance]] as const) {
      if (!id) continue;
      for (const hit of await read(`${API}?tags=comment,story_${id}&hitsPerPage=1000`)) {
        // Resposta a um anúncio não é anúncio.
        const ad = String(hit.parent_id) === id ? toAd(hit, now) : null;
        if (ad) await push(ad);
      }
    }

    async function read(url: string): Promise<Hit[]> {
      const { hits } = await http.json<{ hits?: Hit[] }>(url);
      if (!Array.isArray(hits)) throw new SourceError("A fonte respondeu fora do formato esperado.");
      return hits;
    }
  },
};

const ROLE = /\b(engineers?|engineering|developers?|programmers?|designers?|managers?|leads?|head|director|analysts?|scientists?|researchers?|writers?|editors?|sales|marketing|growth|founders?|founding|cto|architects?|specialists?|support|success|recruiters?|accountants?|accounting|operations|devops|sre|sysops|product|data|testers?|evangelists?|consultants?|assistants?|interns?|roles?|positions?|qa)\b/i;
const LINK = /https?:\/\/|^\(?[\w-]+(\.[\w-]+)+(\/\S*)?\)?$/i;
const NOT_AN_AD = /seeking work|applications? closed|position (is )?filled|no longer hiring|^\W*(update|contact|location|edit)\b\s*:/i;

/** "Empresa | Cargo | REMOTE (US) | Full-time | $150k". A ordem muda; a empresa vem primeiro. */
export function readHiring(hit: Hit, now: Date): NormalizedOpportunity | null {
  const header = headerOf(hit);
  const [first = "", ...parts] = header.split("|").map((part) => part.trim()).filter(Boolean);
  if (parts.length === 0 || NOT_AN_AD.test(header)) return null;
  const company = companyName(first.replace(/\([^)]*\)|https?:\/\/\S+/g, ""));
  const roles = parts.filter((part) => ROLE.test(part) && !LINK.test(part));
  const role = roles.find((part) => !/^(remote|on-?site|hybrid|full[- ]?time|part[- ]?time|multiple|various|several|many|\d+ roles?$)/i.test(part));
  const format = parts.filter((part) => part !== role).join(" | ");
  const contract = /\b(contract(or)?|freelance|1099|b2b)\b/i.test(format);
  const fullTime = /\bfull[- ]?time\b/i.test(format);
  const track = contract && !fullTime ? "gig" : "job";
  return build(hit, now, track, {
    title: role ?? (company ? `${company}: várias vagas` : ""),
    company,
    engagement: [fullTime && "Tempo integral", /\bpart[- ]?time\b/i.test(format) && "Meio período", contract && "Contrato"].filter(Boolean).join(" ou ").replace(/ ou [MC]/g, (text) => text.toLowerCase()) || null,
    where: parts.filter((part) => part !== role && !LINK.test(part)),
    pay: header,
  });
}

/** "SEEKING FREELANCER | Remoto | o que precisa". Quem procura trabalho no mesmo tópico fica de fora. */
export function readFreelance(hit: Hit, now: Date): NormalizedOpportunity | null {
  const header = headerOf(hit);
  if (!/seeking (a )?freelancers?/i.test(header) || NOT_AN_AD.test(header)) return null;
  const parts = header.split(/\||\s[–—-]\s/).map((part) => part.trim()).filter((part) => part && !/seeking (a )?freelancers?/i.test(part));
  const body = plainText(hit.comment_text ?? "").split("\n").map((line) => line.trim()).filter(Boolean)[1] ?? "";
  const title = parts.find((part) => ROLE.test(part) && !LINK.test(part)) ?? (body || parts.at(-1));
  return build(hit, now, "gig", { title: title ?? "", company: null, engagement: "Contrato", where: parts.filter((part) => part !== title), pay: header });
}

const headerOf = (hit: Hit) => oneLine((hit.comment_text ?? "").split(/<p>|\n/i)[0] ?? "");

interface Parts {
  title: string;
  company: string | null;
  engagement: string | null;
  /** Os pedaços do cabeçalho que podem dizer de onde é o trabalho. */
  where: string[];
  pay: string;
}

function build(hit: Hit, now: Date, track: Track, { title, company, engagement, where, pay }: Parts): NormalizedOpportunity | null {
  const publishedAt = parseInstant(hit.created_at, now);
  if (!publishedAt || !hit.objectID || !title) return null;
  const remote = where.find((part) => /\b(remote|anywhere)\b/i.test(part));
  return {
    track,
    title: shorten(title, 140),
    company,
    url: `https://news.ycombinator.com/item?id=${hit.objectID}`,
    publishedAt,
    deadline: null,
    description: plainText(hit.comment_text ?? "") || null,
    place: null,
    workMode: remote ? "remote" : workModeIn(where.join(" ")),
    regime: null,
    engagement,
    // Sem "remote" no cabeçalho, o trabalho é onde ele diz que é.
    region: remote ? remoteRegion(remote) : where.join(", ") || "não informado",
    pay: parsePay(pay, track),
  };
}

/** "HYBRID (Berlin) or REMOTE (CET ±2h)": só o que vem com "remote". */
function remoteRegion(part: string): string {
  const [, inside] = /remote[^()|]*\(([^)]*)\)/i.exec(part) ?? [];
  return (inside ?? part.replace(/\([^)]*\)/g, " ").replace(/\b(fully|100%|remote|ok|first|friendly)\b/gi, " "))
    .replace(/\s+/g, " ")
    .replace(/^[\s,:/–—-]+|[\s,:/–—-]+$/g, "");
}
