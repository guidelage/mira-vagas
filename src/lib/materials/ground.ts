import type { Fact } from "../profiles/types.ts";
import { factText } from "../profiles/facts.ts";
import { describeFact } from "../triage/prompt.ts";
import type { FactRef } from "./lines.ts";

/** Só fato que a pessoa confirmou entra em currículo e proposta. */
export const factRefs = (facts: readonly Fact[]): FactRef[] =>
  facts.filter(({ verifiedAt }) => verifiedAt !== null).map((fact) => ({ id: fact.id, label: factText(fact), source: describeFact(fact) }));

export const byId = (refs: readonly FactRef[]): ReadonlyMap<string, FactRef> => new Map(refs.map((ref) => [ref.id, ref]));
