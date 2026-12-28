import { each, SourceError } from "../http.ts";
import { areaQueries } from "../terms.ts";
import { calm, decode, oneLine, parsePay, plainText } from "../text.ts";
import type { CollectorPlugin, NormalizedOpportunity } from "../types.ts";

const HOME = "https://www.99freelas.com.br";
const EMPTY = /nenhum (projeto|resultado)|n[ãa]o (foram|foi) encontrad|sem resultados/i;

/** Lê a busca pública, que o robots.txt do site libera (/projects). */
export const freelas99: CollectorPlugin = {
  id: "freelas99",
  async collect({ search, http, now, push, warn }) {
    await each(
      areaQueries(search),
      async (query) => {
        const page = await http.text(`${HOME}/projects?${new URLSearchParams({ q: query })}`);
        const ads = readProjects(page, now);
        if (ads.length === 0 && !EMPTY.test(decode(page))) throw new SourceError("A página de busca mudou e o MiraVagas não achou os projetos nela.");
        for (const ad of ads) await push(ad);
      },
      warn,
      2,
    );
  },
};

export function readProjects(page: string, now: Date): NormalizedOpportunity[] {
  return page.split(/<li\b[^>]*\bclass="[^"]*\bresult-item\b/).slice(1).flatMap((item): NormalizedOpportunity[] => {
    const link = /<a\b[^>]*href="(\/project\/[^"?]+)[^"]*"[^>]*>([\s\S]*?)<\/a>/.exec(item);
    const publishedAt = instant(item, "datetime");
    if (!link?.[1] || !publishedAt) return [];
    const facts = oneLine(/<p\b[^>]*\binformation\b[^>]*>([\s\S]*?)<\/(?:p|hgroup)>/.exec(item)?.[1] ?? "");
    const skills = [...item.matchAll(/<a\b[^>]*\bhabilidade\b[^>]*>([\s\S]*?)<\/a>/g)].map(([, name]) => oneLine(name ?? "")).filter(Boolean).join(", ");
    // O texto vem inteiro no atributo, com asteriscos de negrito de quem colou de um chat.
    const text = plainText(/\bdata-content="([^"]*)"/.exec(item)?.[1] ?? "").replace(/\*\*|^#+ /gm, "");
    const [category, level] = facts.split("|").map((part) => part.trim());
    return [{
      track: "gig", title: calm(oneLine(link[2] ?? "")), company: null, url: HOME + link[1],
      publishedAt: new Date(Math.min(publishedAt, now.getTime())).toISOString(),
      deadline: toIso(instant(item, "datetime-restante")),
      description: [text, skills && `Habilidades: ${skills}.`, category && level && `Categoria: ${category}. Nível: ${level}.`].filter(Boolean).join("\n\n") || null,
      place: null, workMode: "remote", regime: null, engagement: "Projeto", region: null, pay: parsePay(facts, "gig"),
    }];
  });
}

/** As datas vêm em milissegundos no atributo, e o navegador é quem as escreve. */
const instant = (item: string, name: string) => Number(new RegExp(`class="${name}"[^>]*cp-datetime="(\\d{12,14})"`).exec(item)?.[1]) || null;
const toIso = (ms: number | null) => (ms === null ? null : new Date(ms).toISOString());
