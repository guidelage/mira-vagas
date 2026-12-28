import { findModel, type Provider } from "../ai/catalog.ts";
import type { Deps } from "../ai/connections.ts";
import { AiError } from "../ai/errors.ts";
import { runJob, type Receipt } from "../ai/run.ts";
import { modelInCharge } from "../ai/view.ts";
import type { Prisma } from "../../generated/prisma/client.ts";
import type { Db } from "../db/client.ts";
import { advanceTo } from "../opportunities/board.ts";
import type { Evidence, Pay } from "../opportunities/types.ts";
import { InvalidInput } from "../profiles/input.ts";
import { loadRecord } from "../profiles/profiles.ts";
import { factText } from "../profiles/facts.ts";
import { describeAd, type Ad } from "../triage/prompt.ts";
import { adTerms, atsScore, type Term } from "./ats.ts";
import { findAvoided } from "./avoid.ts";
import { factRefs } from "./ground.ts";
import { inferHeader, type Header } from "./header.ts";
import { detectLanguage, type Language } from "./language.ts";
import { parseLines, toText } from "./lines.ts";
import { materialJob, PROMPT_VERSION, type Draft, type Question } from "./prompt.ts";
import { newSlug } from "../dossier/slug.ts";
import { loadWriting } from "./style.ts";
import { CHANNELS, KINDS, type Channel, type MaterialKind, type Piece, type Work, type Workspace } from "./types.ts";

/*
 * Material de uma oportunidade: uma peça de cada tipo. Escrever de novo troca o
 * rascunho; o que já foi enviado fica guardado e a versão nova nasce ao lado.
 */

type MaterialRow = Prisma.GeneratedMaterialGetPayload<object>;
type OpportunityRow = Prisma.OpportunityGetPayload<object>;

const LIVE = ["draft", "approved", "sent"] as const;

export async function loadWorkspace(db: Db, opportunityId: string): Promise<Workspace | null> {
  const row = await db.opportunity.findUnique({
    where: { id: opportunityId },
    include: { materials: { where: { status: { in: [...LIVE] } }, orderBy: { updatedAt: "desc" } } },
  });
  const profile = row && (await loadRecord(db, row.profileId));
  if (!row || !profile) return null;
  const [{ avoid }, writer, saved] = await Promise.all([loadWriting(db), modelInCharge(db, "material"), loadHeader(db, profile.id)]);
  const ad = toAd(row);
  const pieces = Object.fromEntries(KINDS.map((kind) => [kind, toPiece(row.materials.find((one) => one.kind === kind))]));
  return {
    opportunity: { id: row.id, track: row.track, title: row.title, company: row.company, source: row.source, url: row.url, stage: row.stage },
    profile: { id: profile.id, name: profile.name, sample: profile.sample },
    header: saved,
    facts: factRefs(profile.facts),
    unverified: profile.facts.filter(({ verifiedAt }) => verifiedAt === null).map((fact) => ({ id: fact.id, label: factText(fact) })),
    ad: describeAd(ad),
    terms: termsOf(row),
    avoid,
    language: languageOf(row),
    channel: suggestChannel(row),
    pieces: pieces as Workspace["pieces"],
    work: Object.fromEntries(KINDS.map((kind) => [kind, works.get(keyOf(row.id, kind)) ?? null])) as Workspace["work"],
    writer,
  };
}

const languageOf = ({ title, description }: OpportunityRow): Language => detectLanguage(`${title}\n${description ?? ""}`);

const termsOf = ({ title, company, location, description, evidence }: OpportunityRow): Term[] =>
  adTerms({ title, company, location, description, requirements: (evidence as unknown as Evidence[]).map(({ requirement }) => requirement) });

/** Vaga se responde no site; freela, onde ele foi publicado. */
function suggestChannel({ track, source }: Pick<OpportunityRow, "track" | "source">): Channel {
  if (/reddit/i.test(source)) return "reddit_dm";
  if (track === "job") return "portal";
  return /hacker news/i.test(source) ? "email" : "upwork";
}

function toAd(row: OpportunityRow): Ad {
  const pay: Pay | null = row.payCents !== null && row.payCurrency && row.payPeriod ? { amount: row.payCents / 100, currency: row.payCurrency, period: row.payPeriod } : null;
  return { id: row.id, track: row.track, title: row.title, company: row.company, location: row.location, engagement: row.engagement, description: row.description, pay };
}

function toPiece(row: MaterialRow | undefined): Piece | null {
  if (!row) return null;
  const known = row.provider && row.model ? findModel(row.provider as Provider, row.model) : undefined;
  return {
    id: row.id, kind: row.kind, channel: row.channel, status: row.status, subject: row.subject,
    language: row.language === "en" ? "en" : "pt",
    lines: readLines(row.sentences),
    questions: row.questions as unknown as Question[],
    writtenAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    sentAt: row.sentAt?.toISOString() ?? null,
    written: row.model && row.provider !== "exemplo"
      ? { model: known?.name ?? row.model, tokens: row.tokensIn + row.tokensOut, costUSD: row.costMicroUsd / 1_000_000, seconds: (row.latencyMs ?? 0) / 1_000 }
      : null,
    slug: row.slug, publicUrl: row.publicUrl, publishedAt: row.publishedAt?.toISOString() ?? null, tracked: row.tracked,
  };
}

/** Exemplo criado por uma versão antiga guardava { requirement, fact }. */
export const readLines = (value: Prisma.JsonValue) =>
  parseLines(Array.isArray(value) ? value.map((item) => (typeof item === "object" && item !== null && "requirement" in item ? { text: item.requirement } : item)) : []);

/* ---------- Quem assina ---------- */

export async function loadHeader(db: Db, profileId: string): Promise<Header> {
  const { fullName, contact, baseResume, location } = await db.profile.findUniqueOrThrow({
    where: { id: profileId },
    select: { fullName: true, contact: true, baseResume: true, location: true },
  });
  const found = inferHeader(baseResume, location);
  return { name: fullName ?? found.name, contact: contact ?? found.contact };
}

export async function saveHeader(db: Db, profileId: string, input: unknown): Promise<void> {
  const raw = (input ?? {}) as Record<string, unknown>;
  const read = (field: string) => (typeof raw[field] === "string" ? raw[field].replace(/\s+/g, " ").trim() : "");
  const [name, contact] = [read("name"), read("contact")];
  const errors = {
    ...(!name && { name: "Escreva o nome que abre o currículo." }),
    ...(name.length > 80 && { name: "Use até 80 caracteres." }),
    ...(contact.length > 240 && { contact: "Use até 240 caracteres." }),
  };
  if (Object.keys(errors).length > 0) throw new InvalidInput(errors);
  await db.profile.update({ where: { id: profileId }, data: { fullName: name, contact } });
}

/* ---------- Escrever ---------- */

/** O Next carrega o módulo em mais de um pacote; o andamento precisa ser um só. */
const shared = globalThis as { miraMaterials?: Map<string, Work> };
const works = (shared.miraMaterials ??= new Map());
const keyOf = (opportunityId: string, kind: MaterialKind) => `${opportunityId}:${kind}`;

/** Sem fato confirmado não há o que escrever: a tela oferece confirmar antes. */
export const NO_FACTS = "Nenhum fato confirmado ainda.";

/**
 * Marca a peça como em andamento e devolve o trabalho para rodar depois da resposta.
 * `null` se ela já está sendo escrita: dois cliques não viram duas cobranças.
 */
export function beginMaterial(db: Db, opportunityId: string, kind: MaterialKind, channel: Channel | null, deps: Deps = {}): (() => Promise<void>) | null {
  const key = keyOf(opportunityId, kind);
  if (works.get(key)?.running) return null;
  const set = (change: Partial<Work>) => works.set(key, { running: true, notice: null, error: null, ...change });
  set({});
  return async () => {
    try {
      await writeMaterial(db, opportunityId, kind, channel, { ...deps, onNotice: (notice) => set({ notice }) });
      works.delete(key);
    } catch (error) {
      if (!(error instanceof AiError)) console.error("[material]", error);
      set({ running: false, error: error instanceof AiError ? error.message : "O MiraVagas parou por uma falha interna." });
    }
  };
}

/** Escreve, confere a lista negra de texto, grava e leva a oportunidade para Pronta para enviar. */
export async function writeMaterial(db: Db, opportunityId: string, kind: MaterialKind, wanted: Channel | null, deps: Deps = {}): Promise<string> {
  const row = await db.opportunity.findUniqueOrThrow({ where: { id: opportunityId } });
  const [profile, writing] = await Promise.all([loadRecord(db, row.profileId), loadWriting(db)]);
  const facts = factRefs(profile?.facts ?? []);
  if (!profile || facts.length === 0) throw new AiError("request", NO_FACTS);
  const channel = CHANNELS.find((option) => option === wanted) ?? suggestChannel(row);
  const language = languageOf(row);
  const terms = kind === "resume" ? termsOf(row) : [];
  const receipts: Receipt[] = [];
  const write = (slips: readonly string[]) =>
    runJob(db, materialJob({ kind, profile, facts, ad: toAd(row), channel, language, writing, terms, slips, onDone: (receipt) => receipts.push(receipt) }), deps);

  let draft = await write([]);
  const slips = slipsOf(draft, writing.avoid);
  if (slips.length > 0) {
    deps.onNotice?.("A primeira versão usou o que está na sua lista negra. Reescrevendo.");
    // Se a segunda chance falhar, vale a primeira, com os termos marcados na tela.
    const second = await write(slips).catch((error: unknown) => {
      if (error instanceof AiError) return null;
      throw error;
    });
    if (second && slipsOf(second, writing.avoid).length < slips.length) draft = second;
  }

  if (kind === "proposal" && (channel === "email" || channel === "portal")) {
    const { name } = await loadHeader(db, profile.id);
    if (name) draft.lines.push({ id: "assinatura", kind: "text", text: name, factIds: [], claim: false });
  }
  const last = receipts.at(-1);
  const sum = (field: "tokensIn" | "tokensOut" | "costMicroUsd" | "latencyMs") => receipts.reduce((total, receipt) => total + receipt[field], 0);
  const data = {
    channel: kind === "proposal" ? channel : null, status: "draft" as const, subject: draft.subject, language, content: toText(draft.lines),
    sentences: draft.lines as unknown as Prisma.InputJsonValue, questions: draft.questions as unknown as Prisma.InputJsonValue,
    atsScore: kind === "resume" ? atsScore(terms, toText(draft.lines)).score : null,
    provider: last?.provider, model: last?.model, promptVersion: PROMPT_VERSION, error: null,
    createdAt: new Date(), tokensIn: sum("tokensIn"), tokensOut: sum("tokensOut"), costMicroUsd: sum("costMicroUsd"), latencyMs: sum("latencyMs"),
  };
  const current = await db.generatedMaterial.findFirst({ where: { opportunityId, kind, status: { in: ["draft", "approved"] } }, orderBy: { updatedAt: "desc" }, select: { id: true } });
  const { id } = current
    ? await db.generatedMaterial.update({ where: { id: current.id }, data, select: { id: true } })
    : await db.generatedMaterial.create({
        data: { ...data, profileId: profile.id, opportunityId, kind, slug: kind === "dossier" ? newSlug(row.company ?? row.title) : null },
        select: { id: true },
      });
  await advanceTo(db, opportunityId, "material_ready");
  return id;
}

const slipsOf = ({ subject, lines, questions }: Draft, avoid: readonly string[]) =>
  findAvoided([subject, ...lines.map(({ text }) => text), ...questions.map(({ question }) => question)].filter(Boolean).join("\n"), avoid);

/* ---------- Editar e enviar ---------- */

/** O que a pessoa editou. A nota é refeita aqui, pela mesma conta que a tela já mostrou. */
export async function saveMaterial(db: Db, id: string, input: unknown): Promise<void> {
  const { subject, lines: raw, writtenAt } = (input ?? {}) as Record<string, unknown>;
  const lines = parseLines(raw);
  if (lines.length === 0) throw new TypeError("Documento vazio.");
  const { kind, status, createdAt, opportunity } = await db.generatedMaterial.findUniqueOrThrow({ where: { id }, select: { kind: true, status: true, createdAt: true, opportunity: true } });
  // O que já saiu não muda, e uma edição atrasada não passa por cima do que a IA acabou de escrever.
  if (status === "sent" || (writtenAt !== undefined && writtenAt !== createdAt.toISOString())) return;
  const content = toText(lines);
  await db.generatedMaterial.update({
    where: { id },
    data: {
      subject: typeof subject === "string" ? subject.replace(/\s+/g, " ").trim().slice(0, 160) || null : null,
      sentences: lines as unknown as Prisma.InputJsonValue,
      content,
      ...(kind === "resume" && opportunity && { atsScore: atsScore(termsOf(opportunity), content).score }),
    },
  });
}

/** Currículo e mensagem saem juntos, então os dois rascunhos passam a enviados. */
export async function markSent(db: Db, opportunityId: string): Promise<void> {
  const now = new Date();
  await db.generatedMaterial.updateMany({
    where: { opportunityId, kind: { in: ["resume", "proposal"] }, status: { in: ["draft", "approved"] } },
    data: { status: "sent", approvedAt: now, sentAt: now },
  });
  await advanceTo(db, opportunityId, "sent");
}

/** Marcou como enviada sem querer, ou precisa corrigir: volta a ser rascunho. O card fica onde está. */
export async function reopenMaterial(db: Db, id: string): Promise<void> {
  await db.generatedMaterial.updateMany({ where: { id, status: "sent" }, data: { status: "draft", approvedAt: null, sentAt: null } });
}

/** Dá para escrever agora? Sem fato confirmado ou sem IA, a tela Material diz o que falta. */
export async function canWrite(db: Db, opportunityId: string): Promise<boolean> {
  const { profileId } = await db.opportunity.findUniqueOrThrow({ where: { id: opportunityId }, select: { profileId: true } });
  const [facts, writer] = await Promise.all([db.factBankItem.count({ where: { profileId, verifiedAt: { not: null } } }), modelInCharge(db, "material")]);
  return facts > 0 && writer !== null;
}
