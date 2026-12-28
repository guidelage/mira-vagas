import { calm, companyName, decode, parseInstant, plainText } from "../text.ts";
import type { CollectorPlugin, Pay } from "../types.ts";

/** A Remote OK pede para ser citada como fonte, com link direto e sem o logotipo. */
const API = "https://remoteok.com/api";

interface RemoteOkJob {
  legal?: string;
  date?: string;
  company?: string;
  position?: string;
  description?: string;
  location?: string;
  url?: string;
  salary_min?: number;
}

export const remoteok: CollectorPlugin = {
  id: "remoteok",
  async collect({ http, now, push }) {
    const jobs = await http.json<RemoteOkJob[]>(API);
    for (const job of Array.isArray(jobs) ? jobs : []) {
      const publishedAt = parseInstant(job.date, now);
      if (!job.url || !job.position || !publishedAt) continue; // o primeiro item é o aviso legal
      const title = calm(decode(job.position).replace(/\s*\(remote\)\s*$/i, ""));
      const gig = /\b(freelancer?|contractor)\b/i.test(title);
      await push({
        track: gig ? "gig" : "job",
        title,
        company: companyName(decode(job.company ?? "")),
        url: job.url,
        publishedAt,
        deadline: null,
        description: plainText(job.description ?? "") || null,
        place: null,
        workMode: "remote",
        regime: null,
        engagement: gig ? "Contrato" : null,
        region: job.location ?? "",
        pay: payOf(job.salary_min),
      });
    }
  },
};

/** Zero quer dizer "não informado". O período não vem, mas o tamanho do número diz. */
function payOf(minimum: number | undefined): Pay | null {
  if (!minimum || minimum < 0) return null;
  return { cents: Math.round(minimum * 100), currency: "USD", period: minimum < 500 ? "hour" : minimum < 15_000 ? "month" : "year" };
}
