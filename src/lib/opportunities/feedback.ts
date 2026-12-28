import { FeedbackReason } from "../../generated/prisma/enums.ts";
import type { Prisma } from "../../generated/prisma/client.ts";
import type { Db } from "../db/client.ts";
import { inFocus } from "./focus.ts";
import { payOf } from "./screen.ts";
import type { Pay, Verdict } from "./types.ts";

/** O navegador manda o que quiser. Só passa um 👍/👎 bem formado, ou `null` para desfazer. */
export function parseVerdict(input: unknown): Verdict | null {
  if (input === null) return null;
  const { vote, reason = null } = (typeof input === "object" ? input : {}) as { vote?: unknown; reason?: unknown };
  if (vote === "up") return { vote };
  const known = Object.values(FeedbackReason).find((option) => option === reason) ?? null;
  if (vote === "down" && known === reason) return { vote, reason: known };
  throw new TypeError("Retorno inválido.");
}

/**
 * Guarda o 👍/👎 junto da nota e da triagem que a pessoa estava julgando, para os Evals. `at` só
 * vem ao desfazer a retirada: o voto volta com a data que tinha, e não vira o exemplo mais novo.
 */
export async function saveVerdict(db: Db, opportunityId: string, verdict: Verdict | null, at: unknown = null): Promise<void> {
  const updatedAt = at === null ? undefined : new Date(String(at));
  if (updatedAt && !(updatedAt.getTime() <= Date.now())) throw new TypeError("Data inválida.");
  if (!verdict) {
    await db.feedbackEval.deleteMany({ where: { opportunityId } });
    return;
  }
  const { score, scoredById } = await db.opportunity.findUniqueOrThrow({ where: { id: opportunityId }, select: { score: true, scoredById: true } });
  const data = {
    vote: verdict.vote,
    reason: verdict.vote === "down" ? verdict.reason : null,
    triageLogId: scoredById,
    score,
    ...(updatedAt && { updatedAt }),
  };
  await db.feedbackEval.upsert({ where: { opportunityId }, create: { opportunityId, ...data }, update: data });
}

/** Um voto como exemplo para a triagem: só o que ajuda a reconhecer outro parecido. */
export interface Example {
  liked: boolean;
  reason: FeedbackReason | null;
  title: string;
  source: string;
  engagement: string | null;
  location: string | null;
  pay: Pay | null;
}

/** De cada lado. Vão junto de todo lote, então são poucos. */
const EXAMPLES = 4;

const latest = (profileId: string, vote: "up" | "down") =>
  ({ where: { vote, opportunity: inFocus(profileId) }, orderBy: [{ updatedAt: "desc" }, { id: "desc" }], take: EXAMPLES }) satisfies Prisma.FeedbackEvalFindManyArgs;

/** Um voto em Perfis, com o que a pessoa precisa para reconhecer e tirar. */
export interface Vote {
  opportunityId: string;
  title: string;
  company: string | null;
  verdict: Verdict;
  at: string;
  /** Está entre os que vão para a IA agora. */
  example: boolean;
}

/** Todos os votos do perfil, do mais novo para o mais antigo. */
export async function loadVotes(db: Db, profileId: string): Promise<Vote[]> {
  const [rows, ...used] = await Promise.all([
    db.feedbackEval.findMany({ where: { opportunity: { profileId } }, orderBy: [{ updatedAt: "desc" }, { id: "desc" }], include: { opportunity: { select: { title: true, company: true } } } }),
    db.feedbackEval.findMany({ ...latest(profileId, "up"), select: { id: true } }),
    db.feedbackEval.findMany({ ...latest(profileId, "down"), select: { id: true } }),
  ]);
  const examples = new Set(used.flat().map(({ id }) => id));
  return rows.map(({ id, opportunityId, vote, reason, updatedAt, opportunity }) => ({
    opportunityId, ...opportunity, verdict: vote === "up" ? { vote } : { vote, reason }, at: updatedAt.toISOString(), example: examples.has(id),
  }));
}

/** Os últimos 👍 e 👎 do perfil, com título, faixa, formato e fonte. */
export async function loadExamples(db: Db, profileId: string): Promise<Example[]> {
  const last = (vote: "up" | "down") =>
    db.feedbackEval.findMany({
      ...latest(profileId, vote),
      select: { reason: true, opportunity: { select: { title: true, source: true, engagement: true, location: true, payCents: true, payCurrency: true, payPeriod: true } } },
    });
  const [liked, refused] = await Promise.all([last("up"), last("down")]);
  return [...liked.map((row) => ({ ...row, liked: true })), ...refused.map((row) => ({ ...row, liked: false }))].map(({ liked, reason, opportunity }) => ({
    liked, reason, title: opportunity.title, source: opportunity.source, engagement: opportunity.engagement, location: opportunity.location, pay: payOf(opportunity),
  }));
}
