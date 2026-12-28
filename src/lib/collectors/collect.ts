import { listingOf } from "../../../services/collectors/filters.ts";
import type { NormalizedOpportunity, Search } from "../../../services/collectors/types.ts";
import { Prisma } from "../../generated/prisma/client.ts";
import { inCloud } from "../cloud.ts";
import type { Db } from "../db/client.ts";
import { blocker, companyKey, loadBlocklist } from "../opportunities/blocklist.ts";
import { canonicalUrl, dedupeHash, normalize, sameDayKey } from "../opportunities/dedupe.ts";
import { refusalsOf, refusedBy } from "../profiles/learned.ts";
import { loadRecord } from "../profiles/profiles.ts";
import { tracksOf, type ProfileRecord } from "../profiles/types.ts";
import { isPlaceholder } from "../resume/import.ts";
import { loadRedditAccess } from "./access.ts";
import { collectInline } from "./inline.ts";
import { sourcesFor, whyIdle, type FocusSource } from "./sources.ts";
import { collectInProcess, type Collect } from "./spawn.ts";

const DAY = 86_400_000;
/** Depois de enviar para uma empresa, ela não volta ao radar por este tempo. */
export const LOCK_DAYS = 90;
/** Limites por fonte, para a triagem do dia caber no teto e na paciência. */
const MAX_PER_RUN = 30;
const MAX_PER_COMPANY = 3;
const WORKERS = 4;
/** Mais que isto e a coleta com certeza não está mais rodando. */
export const STALE = 3 * 60_000;
export const INTERRUPTED = "O MiraVagas foi fechado no meio desta coleta.";

export interface CollectDeps {
  /** Quem lê a fonte. Nos testes, uma função no lugar do processo. */
  collect?: Collect;
  cipherKey?: Buffer;
  now?: () => Date;
  onProgress?: (done: number, total: number) => void;
}

export interface CollectSummary {
  sources: number;
  failed: number;
  inserted: number;
}

/** O perfil ainda não diz o que procurar. */
export class NothingToSearch extends Error {
  override name = "NothingToSearch";
}

/**
 * Consulta as fontes do foco do perfil, cada uma por conta própria: a falha de uma
 * vira histórico dela e não atrapalha as outras. Nenhum token de LLM é gasto aqui.
 */
export async function collect(db: Db, profileId: string, deps: CollectDeps = {}): Promise<CollectSummary> {
  const { collect: read = inCloud() ? collectInline : collectInProcess, now = () => new Date(), onProgress } = deps;
  const profile = await loadRecord(db, profileId);
  if (!profile) throw new NothingToSearch("Este perfil não existe mais.");
  const search = await searchOf(db, profile);
  await closeInterrupted(db, now());

  const access = await loadRedditAccess(db, deps.cipherKey);
  const queue = sourcesFor(profile.focus).filter((source) => whyIdle(source, profile) === null);
  const summary: CollectSummary = { sources: queue.length, failed: 0, inserted: 0 };
  let done = 0;
  onProgress?.(0, queue.length);

  // Uma fonte grava de cada vez: a trava de repetidos vale também entre elas.
  let writing: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
    const result = writing.then(work);
    writing = result.catch(() => {});
    return result;
  };

  async function runSource(source: FocusSource) {
    const startedAt = now();
    const { id } = await db.collectorRun.create({ data: { profileId, collector: source.id, source: source.name, startedAt }, select: { id: true } });
    let failure: string | null;
    try {
      const report = await read({ source: source.id, search, access: source.takesAccess ? access : null });
      const inserted = await inTurn(async () => (await insertAds(db, { profileId, runId: id, source: source.name, ads: report.ads, now: now() })).length);
      failure = report.error;
      summary.inserted += inserted;
      await db.collectorRun.update({
        where: { id },
        data: { status: failure ? "failed" : "ok", finishedAt: now(), found: report.seen, inserted, error: failure ?? report.missing },
      });
    } catch (error) {
      console.error(`[${source.id}]`, error);
      failure = "Falha interna do MiraVagas ao guardar o que veio.";
      await db.collectorRun.update({ where: { id }, data: { status: "failed", finishedAt: now(), error: failure } }).catch(() => {});
    }
    if (failure) summary.failed++;
    onProgress?.(++done, queue.length);
  }

  const pending = [...queue];
  await Promise.all(
    Array.from({ length: WORKERS }, async () => {
      for (let source = pending.shift(); source; source = pending.shift()) await runSource(source);
    }),
  );
  return summary;
}

/** O perfil em forma de busca. Sem busca escrita, vale o nome do perfil, e na falta dele as habilidades. */
export async function searchOf(db: Db, profile: ProfileRecord): Promise<Search> {
  const fallback = isPlaceholder(profile.name) ? profile.skills.slice(0, 3) : [profile.name];
  const queries = profile.searchQueries.length > 0 ? profile.searchQueries : fallback;
  if (queries.length === 0) throw new NothingToSearch("Diga em Perfis o que procurar, ou importe seu currículo.");
  const rows = await db.opportunity.findMany({ where: { profileId: profile.id, canonicalUrl: { not: null } }, select: { canonicalUrl: true } });
  return {
    tracks: tracksOf(profile.focus),
    queries,
    skills: profile.skills,
    regimes: profile.regimes,
    workModes: profile.workModes,
    location: profile.location,
    maxAgeDays: profile.maxAgeDays,
    refusals: refusalsOf(profile.learned),
    known: rows.flatMap(({ canonicalUrl: url }) => url ?? []),
  };
}

/** Execução que ficou aberta porque o MiraVagas foi fechado. */
export async function closeInterrupted(db: Db, now: Date): Promise<void> {
  await db.collectorRun.updateMany({
    where: { status: "running", startedAt: { lt: new Date(now.getTime() - STALE) } },
    data: { status: "failed", finishedAt: now, error: INTERRUPTED },
  });
}

interface Batch {
  profileId: string;
  /** `null` quando não veio de uma coleta, e sim de um agente. */
  runId: string | null;
  source: string;
  ads: readonly NormalizedOpportunity[];
  now: Date;
}

/** Guarda o que é novo. Ficam de fora repetidos, a lista negra, o que o perfil recusa e empresas em que a pessoa já está no processo. Devolve os ids. */
export async function insertAds(db: Db, { profileId, runId, source, ads, now }: Batch): Promise<string[]> {
  const [blocklist, locked, profile, posted] = await Promise.all([loadBlocklist(db), lockedCompanies(db, profileId, now), loadRecord(db, profileId), postedBy(db, profileId, source, ads)]);
  const refusals = profile && refusalsOf(profile.learned);
  const blocked = blocker(blocklist);
  const perCompany = new Map<string, number>();
  const twins = new Set<string>();
  const inserted: string[] = [];

  for (const ad of [...ads].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))) {
    if (inserted.length >= MAX_PER_RUN) break;
    const listing = listingOf(ad);
    if (blocked(ad) || (refusals && refusedBy(refusals, listing))) continue;
    const key = sameDayKey({ ...listing, source, company: ad.company, pay: ad.pay, publishedAt: new Date(ad.publishedAt) });
    if (key && posted.has(key)) continue;
    const company = ad.company && companyKey(ad.company);
    if (company && (locked.has(company) || (perCompany.get(company) ?? 0) >= MAX_PER_COMPANY)) continue;
    // Sem empresa, a trava de título não vale; o que denuncia a republicação é o texto igual.
    const twin = !company && ad.description ? normalize(`${ad.title} ${ad.description}`).slice(0, 600) : null;
    if (twin && twins.has(twin)) continue;
    if (!company && ad.description && (await db.opportunity.count({ where: { profileId, source, title: ad.title, description: ad.description } })) > 0) continue;

    const id = await create(db, profileId, runId, source, ad, now);
    if (!id) continue;
    inserted.push(id);
    if (key) posted.add(key);
    if (twin) twins.add(twin);
    if (company) perCompany.set(company, (perCompany.get(company) ?? 0) + 1);
  }
  return inserted;
}

/** O que esta fonte já publicou nos dias destes anúncios. */
async function postedBy(db: Db, profileId: string, source: string, ads: readonly NormalizedOpportunity[]): Promise<Set<string>> {
  if (ads.length === 0) return new Set();
  const oldest = ads.reduce((least, ad) => Math.min(least, Date.parse(ad.publishedAt)), Infinity);
  const rows = await db.opportunity.findMany({ where: { profileId, source, publishedAt: { gte: new Date(oldest - DAY) } } });
  return new Set(
    rows.flatMap(({ payCents: cents, payCurrency: currency, payPeriod: period, ...row }) =>
      sameDayKey({ ...row, pay: cents !== null && currency && period ? { cents, currency, period } : null }) ?? []),
  );
}

/** Empresas para as quais a pessoa enviou algo há menos de 90 dias. */
async function lockedCompanies(db: Db, profileId: string, now: Date): Promise<Set<string>> {
  const rows = await db.opportunity.findMany({
    where: {
      profileId,
      company: { not: null },
      stage: { in: ["sent", "interview", "closed"] },
      stageChangedAt: { gte: new Date(now.getTime() - LOCK_DAYS * DAY) },
    },
    select: { company: true },
  });
  return new Set(rows.flatMap(({ company }) => (company ? [companyKey(company)] : [])));
}

/** `null` se o anúncio já existe: as duas travas de repetido são do banco. */
async function create(db: Db, profileId: string, collectorRunId: string | null, source: string, ad: NormalizedOpportunity, now: Date): Promise<string | null> {
  const { track, title, company, url, description, pay } = ad;
  const { location, engagement } = listingOf(ad);
  try {
    const { id } = await db.opportunity.create({
      data: {
        profileId, collectorRunId, track, title, company, source, url, description,
        location, engagement,
        canonicalUrl: canonicalUrl(url),
        dedupeHash: dedupeHash({ company, title, url }),
        payCents: pay?.cents, payCurrency: pay?.currency, payPeriod: pay?.period,
        publishedAt: new Date(ad.publishedAt),
        deadline: ad.deadline ? new Date(ad.deadline) : null,
        collectedAt: now,
      },
      select: { id: true },
    });
    return id;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return null;
    throw error;
  }
}
