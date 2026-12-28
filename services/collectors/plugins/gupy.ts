import { STATES, stateOf } from "../../../src/lib/places.ts";
import type { Regime, WorkMode } from "../../../src/lib/profiles/types.ts";
import { each } from "../http.ts";
import { portalQueries } from "../terms.ts";
import { calm, companyName, parseInstant, plainText, unglue } from "../text.ts";
import type { CollectorPlugin, NormalizedOpportunity } from "../types.ts";

const API = "https://portal.gupy.io/api/job-search/jobs";
/** O máximo que a API entrega por vez. Vêm da mais nova para a mais antiga. */
const LIMIT = "100";

interface GupyJob {
  name?: string;
  description?: string;
  careerPageName?: string;
  type?: string;
  publishedDate?: string;
  applicationDeadline?: string | null;
  workplaceType?: string;
  city?: string;
  state?: string;
  jobUrl?: string;
}

const REGIMES: Record<string, Regime> = {
  vacancy_type_effective: "employee",
  vacancy_type_temporary: "temporary",
  vacancy_type_summer: "temporary",
  vacancy_type_internship: "internship",
  vacancy_type_apprentice: "internship",
  vacancy_legal_entity: "contractor",
  vacancy_type_autonomous: "contractor",
};
const MODES: Record<string, WorkMode> = { "on-site": "onsite", hybrid: "hybrid", remote: "remote" };

export const gupy: CollectorPlugin = {
  id: "gupy",
  async collect({ search, http, now, push, warn }) {
    const requests = portalQueries(search).flatMap((jobName) => scopes(search).map((scope) => ({ jobName, ...scope })));
    await each(
      requests,
      async (request) => {
        const query = new URLSearchParams({ ...request, limit: LIMIT, offset: "0" });
        const { data } = await http.json<{ data?: GupyJob[] }>(`${API}?${query}`);
        for (const job of Array.isArray(data) ? data : []) {
          const ad = toAd(job, now);
          if (ad) await push(ad);
        }
      },
      warn,
    );
  },
};

/** Perto de casa e, à parte, remoto do país todo. Sem local no perfil, tudo de uma vez. */
function scopes({ location, workModes }: { location: string | null; workModes: readonly WorkMode[] }): Record<string, string>[] {
  const accepts = (mode: WorkMode) => workModes.length === 0 || workModes.includes(mode);
  const remote = { workplaceType: "remote" };
  if (!accepts("hybrid") && !accepts("onsite")) return [remote];
  const state = stateOf(location);
  if (!state) return [{}];
  return [{ state: STATES[state] ?? "" }, ...(accepts("remote") ? [remote] : [])];
}

function toAd(job: GupyJob, now: Date): NormalizedOpportunity | null {
  const publishedAt = parseInstant(job.publishedDate, now);
  // Banco de talentos não é vaga aberta.
  if (!job.name || !job.jobUrl || !publishedAt || job.jobUrl.includes("inactive") || job.type === "vacancy_type_talent_pool") return null;
  const uf = stateOf(job.state ?? null);
  return {
    track: "job",
    title: calm(job.name),
    company: companyOf(job.careerPageName, job.jobUrl),
    url: job.jobUrl.split("?")[0] ?? job.jobUrl,
    publishedAt,
    deadline: job.applicationDeadline || null,
    description: unglue(plainText(job.description ?? "")) || null,
    place: [job.city, uf ?? job.state].filter(Boolean).join(", ") || null,
    workMode: MODES[job.workplaceType ?? ""] ?? null,
    regime: REGIMES[job.type ?? ""] ?? null,
    engagement: null,
    region: null,
    pay: null,
  };
}

/** Título de menu que algumas empresas deixam no lugar do nome. */
const NOT_A_NAME = /^(quem somos|sobre( n[óo]s)?|vagas?|carreiras?|oportunidades|trabalhe (conosco|com a gente)|venha (fazer parte|trabalhar).*|home|in[íi]cio|jobs?|careers?)$/i;

function companyOf(name: string | undefined, url: string): string | null {
  if (name && !NOT_A_NAME.test(name.trim())) return companyName(name);
  const [, address] = /^https?:\/\/([a-z0-9-]+)\.gupy\.io/i.exec(url) ?? [];
  if (!address || /confidencial/i.test(address)) return null;
  return companyName(address.split("-").map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" "));
}
