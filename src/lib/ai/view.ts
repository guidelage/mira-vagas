import type { Db } from "../db/client.ts";
import { loadChain } from "./connections.ts";
import { ofProvider, type Task } from "./catalog.ts";

/** Quem vai fazer o trabalho: "Claude Opus 5.6, da Anthropic". `null` sem chave. */
export async function modelInCharge(db: Db, task: Task): Promise<string | null> {
  const [choice] = await loadChain(db, task);
  return choice === undefined ? null : `${choice.model.name}, ${ofProvider(choice.provider)}`;
}
