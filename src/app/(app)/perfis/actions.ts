"use server";

import { refresh } from "next/cache";
import { AiError } from "@/lib/ai/errors";
import { db } from "@/lib/db";
import { takeDownProfile } from "@/lib/dossier/dossier";
import { addFact, deleteFact, saveFact, verifyFact, verifyFacts } from "@/lib/profiles/facts";
import { createProfile, deleteProfile, saveFocus, saveSection } from "@/lib/profiles/profiles";
import type { Focus, Section } from "@/lib/profiles/types";
import { answer, submit, text, type FormResult } from "@/lib/request";
import { buildProfile, createFromResume } from "@/lib/resume/import";
import { readPastedResume, readResumeFile } from "@/lib/resume/read";

export async function createProfileAction(input: unknown): Promise<FormResult> {
  return submit(() => createProfile(db, input));
}

export async function saveProfileAction(profileId: string, section: Section, input: unknown): Promise<FormResult> {
  return submit(() => saveSection(db, text(profileId), section, input));
}

export async function saveFocusAction(profileId: string, focus: Focus): Promise<void> {
  await saveFocus(db, text(profileId), focus);
  refresh();
}

/** Os dossiês saem do ar antes. Se algum não sair, o perfil fica. */
export async function deleteProfileAction(profileId: string): Promise<FormResult> {
  return submit(async () => {
    await takeDownProfile(db, text(profileId));
    await deleteProfile(db, profileId);
  });
}

export async function addFactAction(profileId: string, input: unknown): Promise<FormResult> {
  return submit(() => addFact(db, text(profileId), input));
}

export async function saveFactAction(factId: string, input: unknown): Promise<FormResult> {
  return submit(() => saveFact(db, text(factId), input));
}

export async function verifyFactAction(factId: string): Promise<void> {
  await verifyFact(db, text(factId));
  refresh();
}

export async function verifyFactsAction(profileId: string, factIds: string[]): Promise<void> {
  if (!Array.isArray(factIds)) throw new TypeError("Lista de fatos inválida.");
  await verifyFacts(db, text(profileId), factIds.map(text));
  refresh();
}

/**
 * Lê o arquivo ou o texto colado e já salva em um perfil novo. Não usa IA nem
 * atualiza a tela: quem faz isso é buildProfileAction, chamada em seguida.
 */
export async function importResumeAction(form: FormData): Promise<FormResult> {
  const file = form.get("file");
  const pasted = form.get("text");
  return answer(async () => {
    if (file instanceof File && file.size > 0) {
      return createFromResume(db, await readResumeFile(await file.bytes()));
    }
    return createFromResume(db, readPastedResume(typeof pasted === "string" ? pasted : ""));
  });
}

/** A IA separa os fatos do currículo base. `false` se não deu: o motivo fica no perfil. */
export async function buildProfileAction(profileId: string): Promise<boolean> {
  try {
    await buildProfile(db, text(profileId));
    return true;
  } catch (error) {
    if (error instanceof AiError) return false;
    throw error;
  } finally {
    refresh();
  }
}

export async function deleteFactAction(factId: string): Promise<void> {
  await deleteFact(db, text(factId));
  refresh();
}
