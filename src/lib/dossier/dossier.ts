import type { Db } from "../db/client.ts";
import { loadHeader, readLines } from "../materials/materials.ts";
import { InvalidInput } from "../profiles/input.ts";
import { HostError } from "./cloudflare.ts";
import { openHost, prepareHost, type HostDeps } from "./host.ts";
import { dossierHtml, goneHtml, HEADERS, POLICY } from "./page.ts";
import { SLUG } from "./slug.ts";
import { toEvent } from "./visits.ts";

/* O dossiê de uma oportunidade: a página, a publicação e a retirada. */

const REMOTE_HEADERS = `/*\n${Object.entries({ "Content-Security-Policy": POLICY, "Cache-Control": "no-store", ...HEADERS }).map(([name, value]) => `  ${name}: ${value}`).join("\n")}\n`;

const languageOf = (value: string | null) => (value === "en" ? "en" : "pt");

/** `visits` é o endereço da contagem, ou `null` para uma página que não conta. */
async function render(db: Db, where: { id: string } | { slug: string }, visits: string | null) {
  const row = await db.generatedMaterial.findUnique({ where, include: { opportunity: { select: { company: true } } } });
  if (row?.kind !== "dossier" || !row.slug) return null;
  const header = await loadHeader(db, row.profileId);
  const html = dossierHtml({ title: row.subject ?? "", recipient: row.opportunity?.company ?? null, header, lines: readLines(row.sentences), language: languageOf(row.language) }, visits);
  return { row, slug: row.slug, html };
}

/** A página neste computador, em /p/[slug]. */
export async function localPage(db: Db, slug: string): Promise<string | null> {
  if (!SLUG.test(slug)) return null;
  return (await render(db, { slug }, `/p/${slug}/evento`))?.html ?? null;
}

/** Põe no ar, ou troca a versão que está. O endereço continua o mesmo. */
export async function publishDossier(db: Db, id: string, deps: HostDeps = {}): Promise<void> {
  await explain(async () => {
    const { client, project, namespace } = await prepareHost(db, deps);
    const page = await render(db, { id }, namespace ? "/evento" : null);
    if (!page) throw new TypeError("Dossiê não encontrado.");
    const { url, tracked } = await client.publish(project, page.slug, { html: page.html, headers: REMOTE_HEADERS }, namespace !== null);
    const now = new Date();
    await db.generatedMaterial.update({ where: { id }, data: { publicUrl: url, publishedAt: now, updatedAt: now, tracked } });
  });
}

export async function unpublishDossier(db: Db, id: string, deps: HostDeps = {}): Promise<void> {
  await explain(() => takeDown(db, id, deps));
}

/** Se a página está no ar, ela sai antes. Se não sair, o dossiê fica, para tentar de novo. */
export async function deleteDossier(db: Db, id: string, deps: HostDeps = {}): Promise<void> {
  await explain(async () => {
    await takeDown(db, id, deps);
    await db.generatedMaterial.deleteMany({ where: { id, kind: "dossier" } });
  });
}

/** Antes de apagar um perfil: depois dele, ninguém mais saberia que as páginas existem. */
export async function takeDownProfile(db: Db, profileId: string, deps: HostDeps = {}): Promise<void> {
  await explain(async () => {
    for (const { id } of await db.generatedMaterial.findMany({ where: { profileId, publicUrl: { not: null } }, select: { id: true } })) await takeDown(db, id, deps);
  });
}

async function takeDown(db: Db, id: string, deps: HostDeps): Promise<void> {
  const row = await db.generatedMaterial.findUnique({ where: { id }, select: { slug: true, publicUrl: true, language: true } });
  if (!row?.publicUrl || !row.slug) return;
  const { client, state } = await openHost(db, deps);
  if (state.project) await client.remove(state.project, row.slug, { html: goneHtml(languageOf(row.language)), headers: REMOTE_HEADERS });
  await db.generatedMaterial.update({ where: { id }, data: { publicUrl: null, publishedAt: null, tracked: false } });
}

/** O plano grátis da Cloudflare deixa listar mil vezes por dia. */
const PULL_EVERY = 60_000;
const shared = globalThis as { miraVisitPulls?: Map<string, number> };
const pulls = (shared.miraVisitPulls ??= new Map());

/** Traz as visitas que a página no ar anotou. Falha aqui não é erro: tenta na próxima. */
export async function pullVisits(db: Db, id: string, { now = Date.now(), ...deps }: HostDeps & { now?: number } = {}): Promise<void> {
  if (now - (pulls.get(id) ?? 0) < PULL_EVERY) return;
  const row = await db.generatedMaterial.findUnique({ where: { id }, select: { slug: true, tracked: true } });
  if (!row?.tracked || !row.slug) return;
  pulls.set(id, now);
  try {
    const { client, state } = await openHost(db, deps);
    if (!state.namespace) return;
    const found = (await client.visits(state.namespace, row.slug)).flatMap(({ id: externalId, at, metadata }) => {
      const event = toEvent(metadata);
      return event && !Number.isNaN(at.getTime()) ? [{ materialId: id, ...event, at, externalId }] : [];
    });
    const known = new Set((await db.dossierVisit.findMany({ where: { materialId: id, externalId: { not: null } }, select: { externalId: true } })).map(({ externalId }) => externalId));
    const fresh = found.filter(({ externalId }) => !known.has(externalId));
    if (fresh.length > 0) await db.dossierVisit.createMany({ data: fresh });
  } catch (error) {
    if (!(error instanceof HostError)) throw error;
  }
}

/** O que a Cloudflare respondeu vira um recado na tela. */
async function explain(work: () => Promise<void>): Promise<void> {
  try {
    await work();
  } catch (error) {
    if (error instanceof HostError) throw new InvalidInput({ host: error.message });
    throw error;
  }
}
