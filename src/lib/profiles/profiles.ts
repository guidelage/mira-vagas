import type { RunStatus } from "../../generated/prisma/enums.ts";
import type { Db } from "../db/client.ts";
import { getSetting, setSetting } from "../settings.ts";
import { toFact } from "./facts.ts";
import { InvalidInput, parseFocus, parseIdentity, parseNewProfile, parseResume, parseSearch, parseTerms } from "./input.ts";
import { REGIMES, type Amount, type Currency, type ProfileRecord, type ProfileSummary, type Section, type WorkMode } from "./types.ts";

const ACTIVE = "profile.active";

export function listProfiles(db: Db): Promise<ProfileSummary[]> {
  return db.profile.findMany({
    select: { id: true, name: true, focus: true, cutoff: true, sample: true },
    orderBy: [{ createdAt: "asc" }, { name: "asc" }],
  });
}

/** O perfil escolhido. Se ele foi apagado, vale o primeiro da lista. */
export async function findActive(db: Db, profiles: readonly ProfileSummary[]): Promise<ProfileSummary | null> {
  const id = await getSetting(db, ACTIVE);
  return profiles.find((profile) => profile.id === id) ?? profiles[0] ?? null;
}

export async function setActiveProfile(db: Db, id: string): Promise<void> {
  await db.profile.findUniqueOrThrow({ where: { id }, select: { id: true } });
  await setSetting(db, ACTIVE, id);
}

export async function saveCutoff(db: Db, profileId: string, cutoff: number): Promise<void> {
  if (!Number.isInteger(cutoff) || cutoff < 0 || cutoff > 100) throw new RangeError("O corte vai de 0 a 100.");
  await db.profile.update({ where: { id: profileId }, data: { cutoff } });
}

export async function saveFocus(db: Db, profileId: string, focus: unknown): Promise<void> {
  await db.profile.update({ where: { id: profileId }, data: { focus: parseFocus(focus) } });
}

/** Só o local, para quem confirma em Vagas o que o currículo já dizia. */
export async function saveLocation(db: Db, profileId: string, location: string): Promise<void> {
  const clean = location.replace(/\s+/g, " ").trim();
  if (!clean || clean.length > 80) throw new TypeError("Local inválido.");
  await db.profile.update({ where: { id: profileId }, data: { location: clean } });
}

export async function loadRecord(db: Db, id: string): Promise<ProfileRecord | null> {
  const row = await db.profile.findUnique({
    where: { id },
    include: {
      facts: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
      triageLogs: { where: { task: "extraction" }, orderBy: { createdAt: "desc" }, take: 1, select: { status: true, error: true, createdAt: true } },
      _count: { select: { opportunities: true, materials: true } },
    },
  });
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    focus: row.focus,
    cutoff: row.cutoff,
    sample: row.sample,
    headline: row.headline,
    baseResume: row.baseResume,
    skills: row.skills as string[],
    searchQueries: row.searchQueries as string[],
    dealbreakers: row.dealbreakers as string[],
    regimes: REGIMES.filter((regime) => (row.regimes as string[]).includes(regime)),
    workModes: row.workModes as WorkMode[],
    location: row.location,
    defaultCurrency: row.defaultCurrency,
    salary: toAmount(row.salaryMinCents, row.salaryCurrency),
    hourlyRate: toAmount(row.hourlyRateMinCents, row.hourlyRateCurrency),
    facts: row.facts.map(toFact),
    reading: toReading(row.triageLogs[0]),
    attached: row._count,
  };
}

/** Depois disto a leitura não volta mais: o MiraVagas foi fechado no meio dela. */
const READING_LIMIT = 10 * 60_000;

function toReading(last: { status: RunStatus; error: string | null; createdAt: Date } | undefined): ProfileRecord["reading"] {
  if (last?.status !== "running") return { running: false, error: last?.error ?? null };
  const running = Date.now() - last.createdAt.getTime() < READING_LIMIT;
  return { running, error: running ? null : "A última leitura foi interrompida no meio." };
}

const toAmount = (cents: number | null, currency: Currency | null): Amount | null =>
  cents !== null && currency ? { amount: cents / 100, currency } : null;

export async function createProfile(db: Db, input: unknown): Promise<string> {
  const data = parseNewProfile(input);
  await requireFreeName(db, data.name);
  return (await db.profile.create({ data, select: { id: true } })).id;
}

const PARSERS = { identity: parseIdentity, search: parseSearch, resume: parseResume };

/** Grava só a parte editada: duas abas abertas em partes diferentes não se atropelam. */
export async function saveSection(db: Db, id: string, section: Section, input: unknown): Promise<void> {
  if (section === "terms") {
    const { focus } = await db.profile.findUniqueOrThrow({ where: { id }, select: { focus: true } });
    await db.profile.update({ where: { id }, data: parseTerms(input, focus) });
    return;
  }
  if (!Object.hasOwn(PARSERS, section)) throw new TypeError("Parte do perfil desconhecida.");
  const data = PARSERS[section](input);
  if ("name" in data) await requireFreeName(db, data.name, id);
  await db.profile.update({ where: { id }, data });
}

/** Vai junto tudo que é só dele. O registro de triagem fica, para a conta de custo não mudar. */
export async function deleteProfile(db: Db, id: string): Promise<void> {
  await db.profile.delete({ where: { id } });
}

/** No seletor só aparece o nome, então dois iguais seriam impossíveis de distinguir. */
async function requireFreeName(db: Db, name: string, except?: string): Promise<void> {
  const same = (other: string) => other.toLocaleLowerCase("pt-BR") === name.toLocaleLowerCase("pt-BR");
  if ((await listProfiles(db)).some((profile) => profile.id !== except && same(profile.name))) {
    throw new InvalidInput({ name: "Já existe um perfil com este nome." });
  }
}
