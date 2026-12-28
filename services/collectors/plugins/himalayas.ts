import { livesAbroad } from "../../../src/lib/places.ts";
import { each } from "../http.ts";
import { portalQueries } from "../terms.ts";
import { calm, companyName, decode, parseInstant, plainText, regimeIn } from "../text.ts";
import type { CollectorPlugin, NormalizedOpportunity, Pay } from "../types.ts";

/** API pública e sem chave. O Himalayas pede para ser citado como fonte, com o link dele sem mudança. */
const API = "https://himalayas.app/jobs/api/search";
/** Sem chave o limite é menor, e cada busca pode virar duas. */
const MAX_QUERIES = 6;

interface HimalayasJob {
  title?: string;
  companyName?: string;
  employmentType?: string;
  minSalary?: number | null;
  salaryPeriod?: string;
  currency?: string | null;
  locationRestrictions?: string[];
  description?: string;
  /** Em segundos. */
  pubDate?: number;
  expiryDate?: number;
  applicationLink?: string;
}

const TYPES = { gig: "Contractor,Temporary", job: "Full Time,Part Time,Intern" };
const ENGAGEMENTS: Record<string, string> = { "Full Time": "Tempo integral", "Part Time": "Meio período", Contractor: "Contrato", Temporary: "Temporário", Intern: "Estágio" };

export const himalayas: CollectorPlugin = {
  id: "himalayas",
  async collect({ search, http, now, push, warn }) {
    // Traz o que aceita quem mora no Brasil, muito dele em português. Treino de IA por tarefa não é o que ninguém procura aqui.
    const country = livesAbroad(search.location) ? undefined : "BR";
    const searches = portalQueries(search).slice(0, MAX_QUERIES).flatMap((q) => search.tracks.map((track) => ({ q, employment_type: TYPES[track], ai_training: "hide", ...(country && { country }) })));
    await each(
      searches,
      async (query) => {
        const { jobs } = await http.json<{ jobs?: HimalayasJob[] }>(`${API}?${new URLSearchParams(query)}`);
        for (const job of jobs ?? []) {
          const ad = toAd(job, now);
          if (ad) await push(ad);
        }
      },
      warn,
      2,
    );
  },
};

export function toAd(job: HimalayasJob, now: Date): NormalizedOpportunity | null {
  const publishedAt = parseInstant(iso(job.pubDate), now);
  if (!job.title || !job.applicationLink || !publishedAt) return null;
  const title = calm(decode(job.title));
  const type = job.employmentType ?? "";
  const gig = type === "Contractor" || type === "Temporary";
  return {
    track: gig ? "gig" : "job",
    title,
    company: companyName(decode(job.companyName ?? "")),
    url: job.applicationLink,
    publishedAt,
    deadline: iso(job.expiryDate),
    description: plainText(job.description ?? "").replace(/\n+Originally posted on Himalayas\s*$/, "") || null,
    place: null,
    workMode: "remote",
    regime: gig ? null : regimeIn(title),
    engagement: ENGAGEMENTS[type] ?? null,
    region: (job.locationRestrictions ?? []).join(", "),
    pay: payOf(job),
  };
}

const iso = (seconds: number | undefined) => (seconds ? new Date(seconds * 1_000).toISOString() : null);

const PERIODS: Record<string, Pay["period"]> = { hourly: "hour", monthly: "month", annual: "year" };
/** Abaixo disto o número é de outro período, que a fonte marcou errado. */
const FLOOR: Record<Pay["period"], number> = { hour: 1, month: 100, year: 5_000, total: 1 };

function payOf({ minSalary, currency, salaryPeriod = "annual" }: HimalayasJob): Pay | null {
  const period = PERIODS[salaryPeriod];
  if (!minSalary || !period || minSalary < FLOOR[period] || (currency !== "BRL" && currency !== "USD" && currency !== "EUR")) return null;
  return { cents: Math.round(minSalary * 100), currency, period };
}
