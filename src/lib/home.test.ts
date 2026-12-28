import assert from "node:assert/strict";
import { test } from "node:test";
import { waitingForYou } from "./home.ts";
import type { PendingReview, TodayOpportunity } from "./opportunities/types.ts";

const opportunity = (id: string, score: number | null, more: Partial<TodayOpportunity> = {}) => ({ id, score, reach: "near", verdict: null, publishedAt: "2026-12-01T00:00:00.000Z", ...more }) as TodayOpportunity;

test("em Hoje só entra o que ainda pede a pessoa, da maior nota para a menor", () => {
  const { best, drafts, facts } = waitingForYou(
    {
      opportunities: [
        opportunity("boa", 80),
        opportunity("melhor", 95),
        opportunity("abaixo", 40),
        opportunity("sem-nota", null),
        opportunity("longe", 99, { reach: "away" }),
        opportunity("julgada", 98, { verdict: { vote: "up" } }),
        opportunity("com-rascunho", 97),
      ],
      pending: [{ id: "r1", opportunityId: "com-rascunho" } as PendingReview],
    },
    70,
    3,
  );
  assert.deepEqual(best.map(({ id }) => id), ["melhor", "boa"]);
  assert.equal(drafts.length, 1);
  assert.equal(facts, 3);
});
