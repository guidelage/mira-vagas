"use server";

import { refresh } from "next/cache";
import { after } from "next/server";
import { db } from "@/lib/db";
import { moveTo } from "@/lib/opportunities/board";
import { parseVerdict, saveVerdict } from "@/lib/opportunities/feedback";
import type { BoardStage } from "@/lib/opportunities/stages";
import type { Verdict } from "@/lib/opportunities/types";
import { saveCutoff, saveLocation, setActiveProfile } from "@/lib/profiles/profiles";
import { begin, stop } from "@/lib/radar";
import { text } from "@/lib/request";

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

export async function saveVerdictAction(opportunityId: string, verdict: Verdict | null): Promise<void> {
  await saveVerdict(db, text(opportunityId), parseVerdict(verdict));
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
