import { normalize } from "../../../src/lib/opportunities/dedupe.ts";
import { cityOf } from "../../../src/lib/places.ts";
import { each, SourceError } from "../http.ts";
import { portalQueries } from "../terms.ts";
import { calm, companyName, oneLine, parseDay, parsePay, plainText, regimeIn, workModeIn } from "../text.ts";
import type { CollectorPlugin, NormalizedOpportunity } from "../types.ts";

const HOME = "https://www.vagas.com.br";
const EMPTY = /n[ãa]o encontramos resultados/i;

/** Lê as páginas de busca públicas, que o robots.txt do site libera (/vagas-de-* e /vagas/v*). */
export const vagas: CollectorPlugin = {
  id: "vagas",
  async collect({ search, http, now, push, warn }) {
    // A busca do país traz só as 40 mais novas. A da cidade garante as de perto.
    const city = cityOf(search.location);
    const near = city && (search.workModes.length === 0 || search.workModes.some((mode) => mode !== "remote"));
    const pages = portalQueries(search).flatMap((query) => [`vagas-de-${slug(query)}`, ...(near ? [`vagas-de-${slug(query)}-em-${slug(city)}`] : [])]);
    await each(
      pages,
      async (address) => {
        const page = await http.text(`${HOME}/${address}?ordenar_por=mais_recentes`);
        const ads = readList(page, now);
        // Sem anúncio e sem o aviso de busca vazia, quem mudou foi a página.
        if (ads.length === 0 && !EMPTY.test(page)) throw new SourceError("A página de busca mudou e o MiraVagas não achou os anúncios nela.");
        for (const ad of ads) await push(ad, async () => readDetails(await http.text(ad.url)));
      },
      warn,
      2,
    );
  },
};

const slug = (text: string) => normalize(text).replaceAll(" ", "-");
const inner = (html: string, pattern: RegExp) => oneLine(pattern.exec(html)?.[1] ?? "");

export function readList(page: string, now: Date): NormalizedOpportunity[] {
  return page.split(/<li\s+class="vaga\b/).slice(1).flatMap((chunk): NormalizedOpportunity[] => {
    const item = chunk.split("</li>")[0] ?? "";
    const link = /<a\b[^>]*href="(\/vagas\/v\d+[^"]*)"[^>]*>([\s\S]*?)<\/a>/.exec(item);
    const publishedAt = parseDay(inner(item, /class="data-publicacao"[^>]*>([\s\S]*?)<\/span>/), now);
    if (!link?.[1] || !publishedAt) return [];
    const level = inner(item, /class="nivelVaga"[^>]*>([\s\S]*?)<\/span>/);
    const snippet = inner(item, /class="detalhes"[^>]*>([\s\S]*?)<\/div>/);
    // O texto do local vem antes da dica com as cidades vizinhas.
    const place = inner(item, /class="vaga-local"[^>]*>([\s\S]*?)<\/?div\b/).replace(/\s*\/\s*/, ", ");
    const title = calm(oneLine(link[2] ?? ""));
    return [{
      track: "job", title, url: HOME + link[1], publishedAt, deadline: null,
      company: companyName(inner(item, /class="emprVaga"[^>]*>([\s\S]*?)<\/span>/)),
      description: [level && `Nível: ${level}.`, snippet].filter(Boolean).join(" ") || null,
      place: place && !/n[ãa]o informad/i.test(place) ? place : null,
      workMode: workModeIn(`${title} ${place}`), regime: regimeIn(title) ?? null, engagement: null, region: null, pay: null,
    }];
  });
}

/** A página da vaga traz o texto inteiro, o salário e o vínculo. */
export function readDetails(page: string): Partial<NormalizedOpportunity> {
  const details: Partial<NormalizedOpportunity> = {};
  for (const [, json] of page.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
    const data = parse(json ?? "");
    if (data?.["@type"] !== "JobPosting") continue;
    if (typeof data.description === "string") details.description = plainText(data.description);
    if (typeof data.validThrough === "string" && !Number.isNaN(Date.parse(data.validThrough))) details.deadline = new Date(`${data.validThrough.slice(0, 10)}T23:59:00-03:00`).toISOString();
    if (data.jobLocationType === "TELECOMMUTE") details.workMode = "remote";
    if (typeof data.jobBenefits === "string" && details.description) details.description += `\n\nBenefícios: ${data.jobBenefits}`;
  }
  const facts = oneLine(/class="infoVaga"[^>]*>([\s\S]*?)<\/ul>/.exec(page)?.[1] ?? "");
  const pay = parsePay(facts, "job");
  const regime = regimeIn(inner(page, /class="info-modelo-contratual"[^>]*>([\s\S]*?)<\/span>/));
  const mode = workModeIn(facts);
  if (pay) details.pay = pay;
  if (regime) details.regime = regime;
  if (mode) details.workMode = mode;
  return details;
}

function parse(json: string): Record<string, unknown> | null {
  try {
    // Quebra de linha solta dentro do texto deixa o JSON do site inválido.
    return JSON.parse(json.replace(/[\u0000-\u001f]+/g, " ")) as Record<string, unknown>;
  } catch {
    return null;
  }
}
