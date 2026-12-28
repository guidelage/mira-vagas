import { cityOf, livesAbroad, STATES, stateOf } from "../../../src/lib/places.ts";
import type { Regime, WorkMode } from "../../../src/lib/profiles/types.ts";
import { SourceError } from "../http.ts";
import { portalQueries } from "../terms.ts";
import { calm, companyName, oneLine, parseInstant, parsePay, plainText, regimeIn, workModeIn } from "../text.ts";
import type { CollectorPlugin, NormalizedOpportunity, Search } from "../types.ts";

/*
 * As páginas que o LinkedIn mostra a visitante, sem login. Uma chamada por vez, com
 * intervalo, e poucas por coleta. Ao primeiro sinal de limite o MiraVagas para e fica com o
 * que já leu: não insiste, não troca de identidade e não abre conta.
 */

const GUEST = "https://www.linkedin.com/jobs-guest/jobs/api";
/** Com 1,5 s ele limitou na oitava chamada. */
const GAP = 2_000;
/** Buscas e textos de vaga por coleta. Juntos cabem no tempo do processo. */
const MAX_LISTS = 5;
const MAX_DETAILS = 9;
const PER_PAGE = 10;
const MONTH = "r2592000";
const MODES: Record<WorkMode, string> = { onsite: "1", remote: "2", hybrid: "3" };

interface Scope {
  location: string;
  /** Só o que se diz remoto, de qualquer lugar do país. */
  remote: boolean;
  /** Códigos de modalidade. O LinkedIn nem sempre obedece, então o texto confirma. */
  modes: string;
}

export const linkedin: CollectorPlugin = {
  id: "linkedin",
  async collect({ search, http, now, push, warn, wait }) {
    let calls = 0;
    const read = async (url: string) => {
      if (calls++ > 0) await wait(GAP);
      const page = await http.text(url, {}, { tries: 1 });
      if (/authwall|\/uas\/login/.test(page) && !/base-search-card|show-more-less-html/.test(page)) throw new SourceError("O LinkedIn pediu login em vez de mostrar as vagas.", 403);
      return page;
    };

    const queue = portalQueries(search).flatMap((keywords) => scopesOf(search).map((scope) => ({ keywords, scope, start: 0 })));
    const lists = Math.min(MAX_LISTS, queue.length * 2);
    let details = 0;
    let delivered = 0;
    let stopped: SourceError | null = null;

    // Lista e textos alternados: se o limite vier no meio, o que já saiu está completo.
    for (let list = 0; list < lists && !stopped; list++) {
      const request = queue.shift();
      if (!request) break;
      const { keywords, scope, start } = request;
      const query = new URLSearchParams({
        keywords: scope.remote ? `${keywords} remoto` : keywords,
        location: scope.location, f_TPR: MONTH, sortBy: "DD", start: String(start), ...(scope.modes && { f_WT: scope.modes }),
      });
      let share = Math.ceil((MAX_DETAILS - details) / (lists - list));
      try {
        const cards = readCards(await read(`${GUEST}/seeMoreJobPostings/search?${query}`), now);
        if (cards.length >= PER_PAGE) queue.push({ keywords, scope, start: start + PER_PAGE });
        for (const card of cards) {
          if (stopped) break;
          await push(scope.remote ? { ...card, workMode: "remote" } : card, async () => {
            // Sem o texto a nota não teria o que ler. Fica para a próxima coleta.
            if (stopped || share-- <= 0) return null;
            details++;
            try {
              const full = readDetails(await read(`${GUEST}/jobPosting/${card.url.split("/").at(-1)}`), card.title, now);
              if (full.description) delivered++;
              return full.description ? full : null;
            } catch (error) {
              // Um anúncio que saiu do ar não quer dizer limite.
              if (!(error instanceof SourceError)) throw error;
              if (error.status !== 404) stopped = error;
              return null;
            }
          });
        }
      } catch (error) {
        if (!(error instanceof SourceError)) throw error;
        stopped = error;
      }
    }
    if (!stopped) return;
    if (delivered === 0) throw stopped;
    warn(`O LinkedIn limitou a leitura no meio. O resto fica para a próxima coleta. ${(stopped as SourceError).message}`);
  },
};

/** Perto de casa e, à parte, remoto do país todo. Sem local no perfil, o Brasil. */
export function scopesOf({ location, workModes }: Pick<Search, "location" | "workModes">): Scope[] {
  const accepts = (mode: WorkMode) => workModes.length === 0 || workModes.includes(mode);
  const abroad = livesAbroad(location);
  const country = abroad ? (location ?? "") : "Brazil";
  const near = (["onsite", "hybrid"] as const).filter(accepts);
  const remote: Scope = { location: country, remote: true, modes: MODES.remote };
  if (near.length === 0) return [remote];
  const place = abroad ? country : placeInEnglish(location);
  // Sem modalidade escolhida a busca fica aberta: muito anúncio não diz qual é.
  const modes = workModes.length === 0 ? "" : near.map((mode) => MODES[mode]).join(",");
  return [{ location: place || country, remote: false, modes }, ...(accepts("remote") ? [remote] : [])];
}

/** "Niterói, RJ" vira "Niterói, Rio de Janeiro, Brazil". Com o país em português ele procura nos Estados Unidos. */
function placeInEnglish(location: string | null): string {
  const state = stateOf(location);
  return [cityOf(location), state && STATES[state], location && "Brazil"].filter((part, at, all) => part && all.indexOf(part) === at).join(", ");
}

export function readCards(page: string, now: Date): NormalizedOpportunity[] {
  return page.split(/<li\b[^>]*>/).slice(1).flatMap((card): NormalizedOpportunity[] => {
    const id = /urn:li:jobPosting:(\d+)/.exec(card)?.[1];
    const title = calm(inner(card, "base-search-card__title"));
    const publishedAt = parseInstant(/<time[^>]*datetime="([^"]+)"/.exec(card)?.[1], now);
    if (!id || !title || !publishedAt) return [];
    const place = placeOf(inner(card, "job-search-card__location"));
    return [{
      track: "job", title, url: `https://www.linkedin.com/jobs/view/${id}`, publishedAt, deadline: null, description: null, place,
      company: companyName(inner(card, "base-search-card__subtitle")),
      workMode: workModeIn(title), regime: regimeIn(title), engagement: null, region: null,
      pay: parsePay(inner(card, "job-search-card__salary-info"), "job"),
    }];
  });
}

/** O texto da primeira marca com esta classe. Dentro dela só há marcas de outro tipo. */
function inner(html: string, name: string): string {
  const [, , text = ""] = new RegExp(`<(\\w+)[^>]*class="[^"]*\\b${name}\\b[^"]*"[^>]*>([\\s\\S]*?)</\\1>`).exec(html) ?? [];
  return oneLine(text.replace(/<!--[\s\S]*?-->/g, ""));
}

/** "Niterói, Rio de Janeiro, Brazil" vira "Niterói, RJ"; "Greater Natal", "Região de Natal, RN". */
function placeOf(text: string): string | null {
  const [, metro] = /^(?:greater\s+(.+?)(?:\s+area)?|(?:grande|regi[ãa]o de)\s+.+)$/i.exec(text) ?? [];
  if (metro) return [`Região de ${metro}`, stateOf(metro)].filter(Boolean).join(", ");
  const parts = text.split(",").map((part) => part.trim()).filter(Boolean);
  if (!/^bra[sz]il$/i.test(parts.at(-1) ?? "")) return parts.join(", ") || null;
  parts.pop();
  const state = stateOf(parts.at(-1) ?? null);
  return parts.length === 0 ? null : [parts[0], state].filter(Boolean).join(", ");
}

const KINDS: [RegExp, { regime?: Regime; engagement?: string }][] = [
  [/internship|est[áa]gio/i, { regime: "internship" }],
  [/temporary|tempor[áa]ri/i, { regime: "temporary" }],
  [/full-time|tempo integral/i, { engagement: "Tempo integral" }],
  [/part-time|meio per[íi]odo/i, { engagement: "Meio período" }],
  [/contract|contrato/i, { engagement: "Contrato" }],
];

/** A modalidade dita com todas as letras: "modelo híbrido", "100% remoto". Citar "times remotos" não conta. */
const MODE_SAID = /\b(?:modelo|modalidade|formato|regime|atua[çc][ãa]o|trabalho|vaga|local|work(?:place)?|position|role|location|100\s?%|fully)\b[^\n.;]{0,40}?(remot[oae]|home[ -]?office|h[íi]brid[oa]?|presencial|on-?site)/i;

export function readDetails(page: string, title: string, now: Date): Partial<NormalizedOpportunity> {
  const text = plainText((/show-more-less-html__markup[^>]*>([\s\S]*?)<\/div>/.exec(page)?.[1] ?? "").replace(/<!--[\s\S]*?-->/g, ""));
  const criteria = [...page.matchAll(/description__job-criteria-text[^>]*>([\s\S]*?)<\/span>/g)].map(([, value]) => oneLine(value ?? ""));
  const kind = KINDS.find(([pattern]) => criteria.some((value) => pattern.test(value)))?.[1];
  const regime = regimeIn(/[^\n]*(?:contrata[çc][ãa]o|regime|v[íi]nculo)[^\n]*/i.exec(text)?.[0] ?? "");
  return {
    description: text || null,
    workMode: workModeIn(title) ?? workModeIn(MODE_SAID.exec(text)?.[1] ?? ""),
    ...kind,
    ...(regime && { regime }),
    // Vaga encerrada continua na busca por um tempo. Prazo vencido a tira da coleta.
    ...(/closed-job|no longer accepting applications|n[ãa]o aceita mais candidaturas/i.test(page) && { deadline: new Date(now.getTime() - 2 * 86_400_000).toISOString() }),
  };
}
