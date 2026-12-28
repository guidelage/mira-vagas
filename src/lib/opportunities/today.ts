import { shorten } from "../../../services/collectors/text.ts";
import { findModel, type Provider } from "../ai/catalog.ts";
import type { Prisma } from "../../generated/prisma/client.ts";
import type { Db } from "../db/client.ts";
import { suggestPlace } from "../places.ts";
import { factRefs } from "../materials/ground.ts";
import { parseLines, review, type FactRef } from "../materials/lines.ts";
import { factText, toFact } from "../profiles/facts.ts";
import type { WorkMode } from "../profiles/types.ts";
import { inFocus } from "./focus.ts";
import { reachOf } from "./reach.ts";
import { loadScreen, payOf, SCREENED } from "./screen.ts";
import type { Evidence, Opportunity, PendingReview, Today, Verdict } from "./types.ts";

/** Vagas mostra o que ainda pede decisão. Depois disso, a oportunidade é da Esteira. */
const undecided = (profileId: string) =>
  ({ ...inFocus(profileId), archivedAt: null, stage: { in: ["found", "triaged"] } }) satisfies Prisma.OpportunityWhereInput;

export const withDetails = {
  feedback: true,
  scoredBy: true,
  materials: { where: { status: { in: ["draft", "approved", "sent"] } }, orderBy: { updatedAt: "desc" }, select: { kind: true } },
} satisfies Prisma.OpportunityInclude;

type OpportunityRow = Prisma.OpportunityGetPayload<{ include: typeof withDetails }>;
type MaterialRow = Prisma.GeneratedMaterialGetPayload<{ include: { opportunity: true } }>;

export async function loadToday(db: Db, profileId: string): Promise<Today> {
  const [profile, screen, facts, opportunities, materials] = await Promise.all([
    loadPlace(db, profileId),
    loadScreen(db, profileId),
    loadFacts(db, profileId),
    db.opportunity.findMany({ where: undecided(profileId), include: withDetails, orderBy: { publishedAt: "desc" } }),
    db.generatedMaterial.findMany({
      where: {
        profileId,
        status: "draft",
        kind: { in: ["resume", "proposal"] },
        // Se a pessoa já enviou por conta própria, o rascunho não espera mais por ela.
        opportunity: { ...inFocus(profileId), archivedAt: null, stage: { in: ["found", "triaged", "material_ready"] } },
      },
      include: { opportunity: true },
      orderBy: { updatedAt: "desc" },
    }),
  ]);
  const { shown, refused, old } = screen(opportunities);
  // A lista já não mostra o que está fora do alcance, então a conta também não.
  const reachable = (rows: typeof opportunities) => rows.filter((row) => reachOf(profile, row) !== "away").length;
  return {
    refused: reachable(refused),
    old: reachable(old),
    opportunities: shown.map((row) => ({ ...toOpportunity(row, facts), reach: reachOf(profile, row) })),
    pending: materials.flatMap((row) => (row.opportunity && screen([row.opportunity]).shown.length > 0 ? toPending(row, row.opportunity, facts) : [])),
    place: { known: profile.location !== null, suggestion: profile.location === null ? suggestPlace(profile.baseResume) : null },
    acceptsRemote: profile.workModes.length === 0 || profile.workModes.includes("remote"),
  };
}

async function loadPlace(db: Db, id: string) {
  const row = await db.profile.findUniqueOrThrow({ where: { id }, select: { location: true, workModes: true, baseResume: true } });
  return { ...row, workModes: row.workModes as WorkMode[] };
}

/** A contagem da barra lateral. Segue a mesma regra da lista para os dois números baterem. */
export async function countAboveCutoff(db: Db, { id, cutoff }: { id: string; cutoff: number }): Promise<number> {
  const [profile, screen, rows] = await Promise.all([
    loadPlace(db, id),
    loadScreen(db, id),
    db.opportunity.findMany({ where: { ...undecided(id), score: { gte: cutoff } }, select: SCREENED }),
  ]);
  return screen(rows).shown.filter((row) => reachOf(profile, row) !== "away").length;
}

/** `ref` só em fato confirmado: é ele que pode sustentar uma frase. */
export type FactIndex = ReadonlyMap<string, { text: string; verified: boolean; ref: FactRef | null }>;

export async function loadFacts(db: Db, profileId: string): Promise<FactIndex> {
  const rows = await db.factBankItem.findMany({ where: { profileId } });
  return new Map(rows.map((row) => [row.id, { text: factText(row), verified: row.verifiedAt !== null, ref: factRefs([toFact(row)])[0] ?? null }]));
}

/** A prova segue o fato: se a pessoa corrige, muda aqui; se apaga, o requisito fica sem prova. */
function toEvidence({ requirement, fact, factId }: Evidence & { factId?: string | null }, facts: FactIndex): Evidence {
  if (!factId) return { requirement, fact };
  const current = facts.get(factId);
  return { requirement, fact: current?.text ?? null, ...(current && !current.verified && { unverified: true }) };
}

export function toOpportunity(row: OpportunityRow, facts: FactIndex): Opportunity {
  const triage = row.scoredBy;
  return {
    id: row.id,
    track: row.track,
    title: row.title,
    company: row.company,
    location: row.location ?? "Local não informado",
    engagement: row.engagement ?? "não informado",
    pay: payOf(row),
    source: row.source,
    url: row.url,
    publishedAt: row.publishedAt.toISOString(),
    deadline: row.deadline?.toISOString() ?? null,
    score: row.score,
    excerpt: row.score === null && row.description ? shorten(row.description.replace(/\s+/g, " "), 600) : null,
    evidence: (row.evidence as unknown as Evidence[]).map((item) => toEvidence(item, facts)),
    redFlags: row.redFlags as string[],
    triage: triage
      ? {
          at: triage.createdAt.toISOString(),
          // Uma chamada avalia vários anúncios: a cada um, a parte dele.
          tokens: Math.round((triage.tokensIn + triage.tokensOut) / triage.items),
          costUSD: triage.costMicroUsd / triage.items / 1_000_000,
          model: findModel(triage.provider as Provider, triage.model)?.name ?? triage.model,
          fallback: triage.fallbackFrom !== null,
        }
      : null,
    materials: [...new Set(row.materials.map(({ kind }) => kind))],
    verdict: toVerdict(row.feedback),
  };
}

function toVerdict(feedback: OpportunityRow["feedback"]): Verdict | null {
  if (!feedback) return null;
  return feedback.vote === "up" ? { vote: "up" } : { vote: "down", reason: feedback.reason };
}

function toPending(row: MaterialRow, opportunity: NonNullable<MaterialRow["opportunity"]>, index: FactIndex): PendingReview {
  const kind = row.kind === "proposal" ? "proposal" : "resume";
  const facts = new Map([...index].flatMap(([id, { ref }]) => (ref ? [[id, ref] as const] : [])));
  const sentences = parseLines(row.sentences).flatMap((line): Evidence[] => {
    const { standing, facts: linked } = review(line, { facts, ad: `${opportunity.title}\n${opportunity.description ?? ""}` });
    if (standing === "neutral") return [];
    const proof = linked.map(({ label }) => label).join("; ");
    return [{ requirement: line.text, fact: standing === "unproven" ? null : proof || "Você confirmou" }];
  });
  const unproven = sentences.filter(({ fact }) => fact === null).length;
  return {
    id: row.id,
    opportunityId: opportunity.id,
    track: opportunity.track,
    kind,
    title: `${kind === "proposal" ? "Proposta" : "Currículo"} para ${opportunity.company ?? opportunity.title}`,
    status:
      unproven === 0
        ? "Rascunho pronto, falta sua revisão"
        : `${unproven} ${unproven === 1 ? "frase" : "frases"} sem fato que comprove`,
    updatedAt: row.updatedAt.toISOString(),
    sentences,
  };
}
