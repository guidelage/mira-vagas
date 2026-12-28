import "server-only";
import { cache } from "react";
import { loadSources, summarize } from "./collectors/status";
import { db } from "./db";
import { countAboveCutoff } from "./opportunities/today";
import { findActive, listProfiles } from "./profiles/profiles";
import type { ProfileSummary } from "./profiles/types";

/** Perfis e o ativo. Layout e página pedem os dois; a consulta roda uma vez por requisição. */
export const loadProfiles = cache(async () => {
  const profiles = await listProfiles(db);
  return { profiles, active: await findActive(db, profiles) };
});

/** Como está cada fonte. A barra e Hoje mostram a mesma conta. */
export const loadHealth = cache((profile: ProfileSummary) => loadSources(db, profile, new Date()));
/** Fatos que vieram do currículo e a pessoa ainda não conferiu. */
export const countUnverified = cache((profileId: string) => db.factBankItem.count({ where: { profileId, verifiedAt: null } }));

/** O que a barra lateral mostra do perfil ativo. */
export async function loadSidebar(profile: ProfileSummary) {
  const [aboveCutoff, sources, unverified] = await Promise.all([
    countAboveCutoff(db, profile),
    loadHealth(profile),
    countUnverified(profile.id),
  ]);
  return { aboveCutoff, sources: summarize(sources), unverified };
}
