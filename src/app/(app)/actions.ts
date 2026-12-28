"use server";

import { refresh } from "next/cache";
import { after } from "next/server";
import { applyChanges, propose, undoChanges } from "@/lib/adjust/adjust";
import { AiError } from "@/lib/ai/errors";
import { db } from "@/lib/db";
import { moveTo } from "@/lib/opportunities/board";
import { parseVerdict, saveVerdict } from "@/lib/opportunities/feedback";
import { archive, restore } from "@/lib/opportunities/archive";
import { editRule, forget, learn } from "@/lib/opportunities/learning";
import type { BoardStage } from "@/lib/opportunities/stages";
import type { Verdict } from "@/lib/opportunities/types";
import { InvalidInput } from "@/lib/profiles/input";
import { saveCutoff, saveLocation, setActiveProfile } from "@/lib/profiles/profiles";
import { begin, stop } from "@/lib/radar";
import { submit, text, type FormResult } from "@/lib/request";

/*
 * Gravações da tela. São endereços abertos a quem alcança o servidor, então o
 * tipo declarado não garante nada: cada valor é conferido antes de chegar ao banco.
 */

export async function switchProfileAction(profileId: string): Promise<void> {
  await setActiveProfile(db, text(profileId));
  refresh();
}

export async function saveCutoffAction(profileId: string, cutoff: number): Promise<void> {
  await saveCutoff(db, text(profileId), cutoff);
  refresh(); // a contagem da barra lateral depende do corte
}

export async function saveVerdictAction(opportunityId: string, verdict: Verdict | null, at: string | null = null): Promise<void> {
  await saveVerdict(db, text(opportunityId), parseVerdict(verdict), at);
  refresh();
}

/** A regra que a pessoa confirmou depois do 👎, e quantas outras saíram da lista com ela. */
export async function learnAction(opportunityId: string, input: unknown): Promise<FormResult & { hidden?: number }> {
  let hidden = 0;
  const result = await submit(async () => {
    ({ hidden } = await learn(db, text(opportunityId), input));
  });
  return { ...result, hidden };
}

export async function forgetAction(profileId: string, ruleIds: string[]): Promise<void> {
  if (!Array.isArray(ruleIds)) throw new TypeError("Lista de regras inválida.");
  await forget(db, text(profileId), ruleIds.map(text));
  refresh();
}

/** Corrige, em Perfis, uma regra que os votos criaram. */
export async function editRuleAction(profileId: string, ruleId: string, input: unknown): Promise<FormResult> {
  return submit(() => editRule(db, text(profileId), text(ruleId), input));
}

export async function archiveAction(opportunityId: string): Promise<void> {
  await archive(db, text(opportunityId));
  refresh();
}

/** Falso quando a vaga voltou, mas uma regra do perfil ainda a esconde. */
export async function restoreAction(opportunityId: string): Promise<boolean> {
  const visible = await restore(db, text(opportunityId));
  refresh();
  return visible;
}

/** Lê o pedido com a IA e devolve a proposta. Não grava nada no perfil. `ai` diz que quem falhou foi a IA, e não o texto. */
export async function proposeAction(profileId: string, request: string): Promise<{ proposal?: Awaited<ReturnType<typeof propose>>; problem?: string; ai?: boolean }> {
  try {
    return { proposal: await propose(db, text(profileId), request) };
  } catch (error) {
    if (error instanceof AiError || error instanceof InvalidInput) return { problem: error.message, ai: error instanceof AiError };
    throw error;
  }
}

/** Grava as mudanças que a pessoa deixou marcadas. */
export async function applyChangesAction(profileId: string, changes: unknown): Promise<FormResult & { applied?: number; hidden?: number }> {
  let done = {};
  const result = await submit(async () => {
    done = await applyChanges(db, text(profileId), changes);
  });
  return { ...result, ...done };
}

export async function undoChangesAction(profileId: string): Promise<void> {
  await undoChanges(db, text(profileId));
  refresh();
}

/** `since` só ao desfazer: devolve a data em que a oportunidade tinha entrado no trilho. */
export async function moveOpportunityAction(opportunityId: string, stage: BoardStage, since: string | null): Promise<void> {
  await moveTo(db, text(opportunityId), stage, since);
  refresh();
}

/** Coleta e, em seguida, dá nota ao que chegou. */
export async function collectAction(profileId: string): Promise<void> {
  await start(profileId, "collect");
}

/** Só as notas que faltam. Com `only`, só a deste anúncio. */
export async function scoreAction(profileId: string, only?: string): Promise<void> {
  await start(profileId, "score", only === undefined ? undefined : text(only));
}

export async function stopAction(profileId: string): Promise<void> {
  stop(text(profileId));
  refresh();
}

/** A pessoa confirma, em um clique, a cidade que o currículo já dizia. */
export async function saveLocationAction(profileId: string, location: string): Promise<void> {
  await saveLocation(db, text(profileId), text(location));
  refresh();
}

/** Responde na hora e trabalha depois: a tela continua livre e acompanha o andamento. */
async function start(profileId: string, work: "collect" | "score", only?: string) {
  const { id } = await db.profile.findUniqueOrThrow({ where: { id: text(profileId) }, select: { id: true } });
  const job = begin(db, id, work, { only });
  if (job) after(job);
  refresh();
}
