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

/** O que a barra lateral mostra do perfil ativo. */
export async function loadSidebar(profile: ProfileSummary) {
  const [aboveCutoff, sources] = await Promise.all([
    countAboveCutoff(db, profile),
    loadSources(db, profile, new Date()),
  ]);
  return { aboveCutoff, sources: summarize(sources) };
}
