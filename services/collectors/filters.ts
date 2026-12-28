import { canonicalUrl } from "../../src/lib/opportunities/dedupe.ts";
import { isNear, livesAbroad, openToBrazil } from "../../src/lib/places.ts";
import { relevance } from "./terms.ts";
import type { NormalizedOpportunity, Search } from "./types.ts";

/** Anúncio mais velho que isto quase sempre já foi preenchido. */
const MAX_AGE_DAYS = 30;
const DAY = 86_400_000;

/**
 * As regras do perfil que não precisam de LLM. O que a fonte não diz não elimina:
 * só sai o que com certeza não serve.
 */
export function profileFilter(search: Search, now: Date): (ad: NormalizedOpportunity) => boolean {
  const relevant = relevance(search);
  const abroad = livesAbroad(search.location);
  return (ad) => {
    if (!search.tracks.includes(ad.track) || !ad.title || !canonicalUrl(ad.url)) return false;
    if (now.getTime() - Date.parse(ad.publishedAt) > MAX_AGE_DAYS * DAY) return false;
    if (ad.deadline && Date.parse(ad.deadline) < now.getTime() - DAY) return false;
    if (ad.track === "job" && ad.regime && search.regimes.length > 0 && !search.regimes.includes(ad.regime)) return false;
    if (ad.workMode && search.workModes.length > 0 && !search.workModes.includes(ad.workMode)) return false;
    if (ad.region !== null && !abroad && !openToBrazil(ad.region)) return false;
    if (ad.workMode !== "remote" && ad.place && search.location && !isNear(search.location, ad.place)) return false;
    return relevant(ad);
  };
}
