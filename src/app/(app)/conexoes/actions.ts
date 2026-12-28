"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE } from "@/lib/access/session";
import { PROVIDERS, type Provider } from "@/lib/ai/catalog";
import { addTypedModel, connectEndpoint, connectKey, removeKey, saveCap, saveChain, saveFree, testConnection } from "@/lib/ai/connections";
import { createAgentKey, removeAgentKey } from "@/lib/api/keys";
import { importSkills, removeImported } from "@/lib/api/skills";
import { removeRedditAccess, saveRedditAccess } from "@/lib/collectors/access";
import { db } from "@/lib/db";
import { removeHost, saveHost } from "@/lib/dossier/host";
import { saveAvoid, saveStyle } from "@/lib/materials/style";
import { saveBlocklist } from "@/lib/opportunities/blocklist";
import { submit, text, type FormResult } from "@/lib/request";

function provider(value: unknown): Provider {
  const known = PROVIDERS.find((candidate) => candidate === value);
  if (!known) throw new TypeError("Provedor desconhecido.");
  return known;
}

export async function connectKeyAction(input: unknown): Promise<FormResult> {
  return submit(async () => void (await connectKey(db, input)));
}

export async function connectEndpointAction(input: unknown): Promise<FormResult> {
  return submit(() => connectEndpoint(db, input));
}

/** O que o provedor respondeu, ou `null` se a chave vale. */
export async function testConnectionAction(name: string): Promise<string | null> {
  const problem = await testConnection(db, provider(name));
  refresh();
  return problem;
}

export async function removeKeyAction(name: string): Promise<void> {
  await removeKey(db, provider(name));
  refresh();
}

/** A chave é de um plano sem cobrança? */
export async function saveFreeAction(name: string, free: boolean): Promise<void> {
  await saveFree(db, provider(name), free);
  refresh();
}

export async function saveChainAction(task: string, models: string[]): Promise<void> {
  await saveChain(db, text(task), models);
  refresh();
}

/** Um modelo que a pessoa escreveu, no fim da ordem. */
export async function addModelAction(task: string, input: unknown): Promise<FormResult> {
  return submit(() => addTypedModel(db, text(task), input));
}

export async function saveCapAction(input: unknown): Promise<FormResult> {
  return submit(() => saveCap(db, input));
}

/** Roteiros de um repositório público, para o agente que a pessoa ligar. */
export async function importSkillsAction(input: unknown): Promise<FormResult> {
  return submit(async () => void (await importSkills(db, input)));
}

export async function removeSkillAction(id: string): Promise<void> {
  await removeImported(db, text(id));
  refresh();
}

export async function saveRedditAction(input: unknown): Promise<FormResult> {
  return submit(() => saveRedditAccess(db, input));
}

export async function removeRedditAction(): Promise<void> {
  await removeRedditAccess(db);
  refresh();
}

export async function saveStyleAction(input: unknown): Promise<FormResult> {
  return submit(() => saveStyle(db, input));
}

export async function saveAvoidAction(input: unknown): Promise<FormResult> {
  return submit(() => saveAvoid(db, input));
}

export async function saveHostAction(input: unknown): Promise<FormResult> {
  return submit(() => saveHost(db, input));
}

export async function removeHostAction(): Promise<FormResult> {
  return submit(() => removeHost(db));
}

/** O `id` da resposta é a chave inteira, que só aparece desta vez. */
export async function createAgentKeyAction(input: unknown): Promise<FormResult> {
  return submit(() => createAgentKey(db, input));
}

export async function removeAgentKeyAction(id: string): Promise<void> {
  await removeAgentKey(db, text(id));
  refresh();
}

export async function logoutAction(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/entrar");
}

export async function saveBlocklistAction(input: unknown): Promise<FormResult> {
  return submit(() => saveBlocklist(db, input));
}
