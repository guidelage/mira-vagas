import { calm, companyName, parseInstant, parsePay, plainText } from "../text.ts";
import type { CollectorPlugin } from "../types.ts";

/** A Remotive pede para ser citada como fonte e que o link leve ao anúncio dela. */
const API = "https://remotive.com/api/remote-jobs";

interface RemotiveJob {
  url?: string;
  title?: string;
  company_name?: string;
  job_type?: string;
  publication_date?: string;
  candidate_required_location?: string;
  salary?: string;
  description?: string;
}

const FORMATS: Record<string, string> = {
  full_time: "Tempo integral", part_time: "Meio período", contract: "Contrato", freelance: "Freela", internship: "Estágio",
};

export const remotive: CollectorPlugin = {
  id: "remotive",
  async collect({ http, now, push }) {
    const { jobs } = await http.json<{ jobs?: RemotiveJob[] }>(API);
    for (const job of Array.isArray(jobs) ? jobs : []) {
      const publishedAt = parseInstant(job.publication_date && `${job.publication_date}Z`, now);
      if (!job.url || !job.title || !publishedAt) continue;
      const track = job.job_type === "contract" || job.job_type === "freelance" ? "gig" : "job";
      await push({
        track,
        title: calm(job.title),
        company: companyName(job.company_name),
        url: job.url,
        publishedAt,
        deadline: null,
        description: plainText(job.description ?? "") || null,
        place: null,
        workMode: "remote",
        regime: null,
        engagement: FORMATS[job.job_type ?? ""] ?? null,
        region: job.candidate_required_location ?? "",
        pay: parsePay(job.salary ?? "", track),
      });
    }
  },
};
