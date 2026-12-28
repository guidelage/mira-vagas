import { canonicalUrl } from "../../src/lib/opportunities/dedupe.ts";
import { profileFilter } from "./filters.ts";
import { createHttp, pause, SourceError, type HttpDeps } from "./http.ts";
import type { CollectorPlugin, Context, Line, Order } from "./types.ts";

/** Detalhe é uma página a mais por anúncio. O resto fica com o resumo da lista. */
const MAX_DETAILS = 15;
const MAX_DESCRIPTION = 12_000;

/** Roda um plugin e escreve uma linha por anúncio que serve ao perfil. Nunca lança. */
export async function run(plugin: CollectorPlugin, { search, access }: Order, write: (line: Line) => void, deps: HttpDeps & { now?: Date } = {}): Promise<void> {
  const { now = new Date(), ...http } = deps;
  const fits = profileFilter(search, now);
  const known = new Set(search.known);
  const read = new Set<string>();
  const sent = new Set<string>();
  let details = 0;

  const context: Context = {
    search,
    access,
    now,
    http: createHttp(http),
    wait: http.sleep ?? pause,
    async push(ad, more) {
      const url = canonicalUrl(ad.url) ?? ad.url;
      if (read.has(url)) return; // a mesma vaga aparece em mais de uma busca
      read.add(url);
      if (known.has(url) || !fits(ad)) return;
      let full = ad;
      if (more && details < MAX_DETAILS) {
        details++;
        // Sem o detalhe, o resumo da lista ainda serve.
        const extra = await more().catch(() => ({}));
        if (extra === null) return;
        full = { ...ad, ...extra };
        if (!fits(full)) return;
      }
      sent.add(url);
      write({ type: "ad", seen: read.size, ad: { ...full, description: full.description?.slice(0, MAX_DESCRIPTION) ?? null } });
    },
    warn: (message) => write({ type: "warn", message }),
  };

  let error: string | null = null;
  try {
    await plugin.collect(context);
  } catch (failure) {
    if (!(failure instanceof SourceError)) console.error(`[${plugin.id}]`, failure);
    error = failure instanceof SourceError ? failure.message : "O leitor desta fonte não entendeu a resposta.";
  }
  write({ type: "end", seen: read.size, error });
}
