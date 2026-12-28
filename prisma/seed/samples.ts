import { sourcesFor } from "../../src/lib/collectors/sources.ts";
import type { Prisma } from "../../src/generated/prisma/client.ts";
import type { Db } from "../../src/lib/db/client.ts";
import { canonicalUrl, dedupeHash } from "../../src/lib/opportunities/dedupe.ts";
import { findActive, listProfiles, setActiveProfile } from "../../src/lib/profiles/profiles.ts";
import type { AdSeed, ProfileSeed } from "./data.ts";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Uma falhando agora e uma que veio pela metade, para a tela Fontes ter o que mostrar. */
const FAILING = "remoteok";
const PARTIAL = "riovagas";
const RUNS_PER_DAY = 6;

/** Apaga só o que o seed criou. Perfil de verdade nunca entra aqui. */
export async function removeSamples(db: Db): Promise<number> {
  // O registro de triagem sobrevive ao perfil, então o de exemplo sai antes.
  await db.triageLog.deleteMany({ where: { profile: { sample: true } } });
  const { count } = await db.profile.deleteMany({ where: { sample: true } });
  return count;
}

/** Recria os exemplos com datas de agora. Mantém ativo o perfil de verdade, se houver um. */
export async function seedSamples(db: Db, samples: readonly ProfileSeed[], now = Date.now()): Promise<void> {
  const before = await findActive(db, await listProfiles(db));
  await removeSamples(db);
  for (const [index, sample] of samples.entries()) await insert(db, sample, now, index);

  const keep = before && samples.some(({ id }) => id === before.id) ? before.id : samples[0]?.id;
  if (keep && (!before || before.sample)) await setActiveProfile(db, keep);
}

async function insert(db: Db, { id: profileId, profile, facts, ads }: ProfileSeed, now: number, index: number) {
  const ago = (ms: number) => new Date(now - ms);
  const proof = new Map(facts.map(([, claim, detail]) => [claim, detail]));

  await db.profile.create({ data: { ...profile, id: profileId, sample: true, createdAt: new Date(now + index) } });
  await db.factBankItem.createMany({
    data: facts.map(([category, claim, detail, extra = {}], i) => ({
      id: `${profileId}-fato-${i + 1}`, profileId, category, claim, detail, metric: extra.metric, organization: extra.where,
      startedOn: extra.start, endedOn: extra.end, origin: extra.origin,
      verifiedAt: extra.unverified ? null : ago(9 * DAY), createdAt: new Date(now + i),
    })),
  });

  const runs: Prisma.CollectorRunCreateManyInput[] = ads.length === 0 ? [] : sourcesFor(profile.focus ?? "both").flatMap(({ id: collector, name: source }, s) =>
    Array.from({ length: RUNS_PER_DAY }, (_, r) => {
      const startedAt = now - 36 * MINUTE - (r * DAY) / RUNS_PER_DAY - s * 4_000;
      const failed = collector === FAILING && r < 2;
      return {
        id: `${profileId}-coleta-${s}-${r}`, profileId, collector, source,
        status: failed ? "failed" as const : "ok" as const,
        startedAt: new Date(startedAt),
        finishedAt: new Date(startedAt + 9_000 + ((s * 7 + r * 3) % 11) * 1_000),
        found: failed ? 0 : 8 + ((s * 5 + r * 7) % 23),
        inserted: failed ? 0 : (s + r) % 5,
        error: failed ? "A fonte pediu para esperar (HTTP 429)." : collector === PARTIAL && r === 1 ? "1 de 3 buscas ficaram sem resposta. A fonte demorou demais para responder." : null,
      };
    }),
  );
  await db.collectorRun.createMany({ data: runs });

  // As triagens antes: cada anúncio aponta para a que lhe deu a nota.
  await db.triageLog.createMany({ data: ads.flatMap((ad, i) => (ad.score === null ? [] : [triage(ad.score, i)])) });
  await db.opportunity.createMany({ data: ads.map((ad, i) => opportunity(ad, i)) });
  await db.feedbackEval.createMany({
    data: ads.flatMap(({ feedback, score }, i) => {
      if (!feedback) return [];
      const vote = feedback === "up" ? { vote: "up" as const } : { vote: "down" as const, reason: feedback };
      return [{ ...vote, score, opportunityId: `${profileId}-${i + 1}`, triageLogId: `${profileId}-triagem-${i + 1}` }];
    }),
  });
  await db.generatedMaterial.createMany({
    data: ads.flatMap(({ material }, i) => {
      if (!material) return [];
      const { kind, channel, minutesAgo, sentences } = material;
      return [{
        id: `${profileId}-material-${i + 1}`, profileId, opportunityId: `${profileId}-${i + 1}`, kind, channel,
        content: sentences.map(([sentence]) => sentence).join("\n\n"),
        language: "pt",
        sentences: sentences.map(([text, evidence], n) => {
          const fact = facts.findIndex((one) => one[2] === evidence);
          return { id: `l${n + 1}`, kind: kind === "resume" ? "item" : "text", text, factIds: fact < 0 ? [] : [`${profileId}-fato-${fact + 1}`], claim: true };
        }),
        provider: "exemplo", model: "modelo-de-exemplo", promptVersion: "exemplo-1",
        tokensIn: 3_100, tokensOut: 540, costMicroUsd: 5_800, latencyMs: 4_200,
        createdAt: ago(minutesAgo * MINUTE), updatedAt: ago(minutesAgo * MINUTE),
      }];
    }),
  });

  function opportunity(ad: AdSeed, i: number): Prisma.OpportunityCreateManyInput {
    const { score, track = "job", company, title, pay, hours, deadlineDays, asks, redFlags = [], source } = ad;
    const url = `https://example.com/${profileId}/anuncio/${i + 1}`;
    const run = runs.find((candidate) => candidate.source === source);
    const publishedAt = ago(hours * HOUR);
    return {
      id: `${profileId}-${i + 1}`, profileId, collectorRunId: run?.id, track, title, company, source, url,
      location: ad.location, engagement: ad.engagement,
      description: `${title}. Requisitos: ${asks.join("; ") || "não informados"}.`,
      canonicalUrl: canonicalUrl(url),
      // O pior caso repete anúncios de propósito, e a trava anti-duplicação barraria.
      dedupeHash: ads.length > 100 ? `${dedupeHash({ company, title, url })}-${i}` : dedupeHash({ company, title, url }),
      payCents: pay ? Math.round(pay[0] * 100) : null,
      payCurrency: pay?.[1],
      payPeriod: pay ? (pay[2] ?? (track === "job" ? "month" : "total")) : null,
      publishedAt, collectedAt: publishedAt,
      deadline: deadlineDays ? new Date(now + deadlineDays * DAY) : null,
      score, redFlags, scoredById: score === null ? null : `${profileId}-triagem-${i + 1}`,
      evidence: score === null ? [] : asks.map((requirement) => ({ requirement, fact: proof.get(requirement) ?? null })),
      stage: ad.stage ?? (score === null ? "found" : "triaged"),
      stageChangedAt: ad.stage ? ago((hours / 2) * HOUR) : publishedAt,
    };
  }

  function triage(score: number, i: number): Prisma.TriageLogCreateManyInput {
    const tokensIn = 1_700 + ((i * 137) % 900);
    const tokensOut = 210 + ((i * 53) % 160);
    return {
      id: `${profileId}-triagem-${i + 1}`, profileId, provider: "exemplo", model: "modelo-de-exemplo",
      promptVersion: "exemplo-1", status: "ok", score, tokensIn, tokensOut,
      costMicroUsd: tokensIn + tokensOut * 5, latencyMs: 900 + ((i * 211) % 1_400), createdAt: ago(34 * MINUTE),
    };
  }
}
