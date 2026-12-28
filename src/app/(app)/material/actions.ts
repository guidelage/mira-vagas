"use server";

import { refresh } from "next/cache";
import { after } from "next/server";
import { db } from "@/lib/db";
import { deleteDossier, publishDossier, pullVisits, unpublishDossier } from "@/lib/dossier/dossier";
import { beginMaterial, canWrite, markSent, reopenMaterial, saveHeader, saveMaterial } from "@/lib/materials/materials";
import { CHANNELS, KINDS, type Channel, type MaterialKind } from "@/lib/materials/types";
import { submit, text, type FormResult } from "@/lib/request";

/** Começa a escrever e responde na hora. Se falta fato ou IA, a tela Material diz o que fazer. */
export async function writeMaterialAction(opportunityId: string, kind: MaterialKind, channel: Channel | null = null): Promise<void> {
  const known = KINDS.find((option) => option === kind);
  if (!known) throw new TypeError("Material desconhecido.");
  if (await canWrite(db, text(opportunityId))) {
    const job = beginMaterial(db, opportunityId, known, CHANNELS.find((option) => option === channel) ?? null);
    if (job) after(job);
  }
  refresh();
}

export async function saveMaterialAction(id: string, input: unknown): Promise<void> {
  await saveMaterial(db, text(id), input);
  refresh(); // voltar pela seta do navegador precisa achar o texto novo
}

export async function saveHeaderAction(profileId: string, input: unknown): Promise<FormResult> {
  return submit(() => saveHeader(db, text(profileId), input));
}

export async function markSentAction(opportunityId: string): Promise<void> {
  await markSent(db, text(opportunityId));
  refresh();
}

export async function reopenMaterialAction(id: string): Promise<void> {
  await reopenMaterial(db, text(id));
  refresh();
}

export async function publishDossierAction(id: string): Promise<FormResult> {
  return submit(() => publishDossier(db, text(id)));
}

export async function unpublishDossierAction(id: string): Promise<FormResult> {
  return submit(() => unpublishDossier(db, text(id)));
}

export async function deleteDossierAction(id: string): Promise<FormResult> {
  return submit(() => deleteDossier(db, text(id)));
}

export async function pullVisitsAction(id: string): Promise<void> {
  await pullVisits(db, text(id));
  refresh();
}
