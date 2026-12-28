import { FeedbackReason } from "../../generated/prisma/enums.ts";
import type { Db } from "../db/client.ts";
import type { Verdict } from "./types.ts";

/** O navegador manda o que quiser. Só passa um 👍/👎 bem formado, ou `null` para desfazer. */
export function parseVerdict(input: unknown): Verdict | null {
  if (input === null) return null;
  const { vote, reason = null } = (typeof input === "object" ? input : {}) as { vote?: unknown; reason?: unknown };
  if (vote === "up") return { vote };
  const known = Object.values(FeedbackReason).find((option) => option === reason) ?? null;
  if (vote === "down" && known === reason) return { vote, reason: known };
  throw new TypeError("Retorno inválido.");
}

/** Guarda o 👍/👎 junto da nota e da triagem que a pessoa estava julgando, para os Evals. */
export async function saveVerdict(db: Db, opportunityId: string, verdict: Verdict | null): Promise<void> {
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
  };
  await db.feedbackEval.upsert({ where: { opportunityId }, create: { opportunityId, ...data }, update: data });
}
