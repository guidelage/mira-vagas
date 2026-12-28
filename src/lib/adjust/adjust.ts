import { randomUUID } from "node:crypto";
import type { Prisma } from "../../generated/prisma/client.ts";
import type { Deps } from "../ai/connections.ts";
import { findModel } from "../ai/catalog.ts";
import { runJob } from "../ai/run.ts";
import type { Db } from "../db/client.ts";
import { loadBlocklist } from "../opportunities/blocklist.ts";
import { asJson, countOpen, floorColumns, MAX_RULES, withoutRules } from "../opportunities/learning.ts";
import { InvalidInput } from "../profiles/input.ts";
import { floorOf, hasTerm, LEVELS, type LearnedRule } from "../profiles/learned.ts";
import { currentRules, loadRecord, undoKey } from "../profiles/profiles.ts";
import { deleteSettings, getSetting, setSetting } from "../settings.ts";
import { clash, readChange, searchAfter, unique, valuesOf, type Proposal } from "./changes.ts";
import { adjustJob, MAX_REQUEST } from "./prompt.ts";

/* Ajustar com IA: propor custa uma chamada e não grava nada no perfil; aplicar não usa IA. */

const MAX_QUERIES = 40;
/** Como a regra que nasceu daqui se apresenta em Perfis, no lugar do anúncio. */
const ORIGIN = { id: "", title: "Ajustar com IA" };

export async function propose(db: Db, profileId: string, request: unknown, deps: Deps = {}): Promise<Proposal & { receipt: { model: string; costMicroUsd: number } | null }> {
  const text = typeof request === "string" ? request.trim() : "";
  if (text.length < 4) throw new InvalidInput({ request: "Escreva o que você quer mudar na busca." });
  if (text.length > MAX_REQUEST) throw new InvalidInput({ request: `Use até ${MAX_REQUEST} caracteres. Agora são ${text.length}.` });
  const profile = await loadRecord(db, profileId);
  if (!profile) throw new TypeError("Perfil desconhecido.");
  let receipt: { model: string; costMicroUsd: number } | null = null;
  const proposal = await runJob(db, { ...adjustJob(profile, text), onDone: ({ provider, model, costMicroUsd }) => void (receipt = { model: findModel(provider, model)?.name ?? model, costMicroUsd }) }, deps);
  return { ...proposal, receipt };
}

/** Os campos que o ajuste alcança. Valor e moeda andam juntos. */
const GROUPS = [["searchQueries"], ["regimes"], ["workModes"], ["location"], ["maxAgeDays"], ["salaryMinCents", "salaryCurrency"], ["hourlyRateMinCents", "hourlyRateCurrency"]] as const;
type Fields = Record<(typeof GROUPS)[number][number], unknown> & { learned: LearnedRule[] };
const pick = (row: object): Fields => Object.fromEntries([...GROUPS.flat(), "learned" as const].map((name) => [name, (row as Fields)[name]])) as unknown as Fields;

/** Grava o que a pessoa deixou marcado, de uma vez. Devolve quantas vagas saíram da lista. */
export async function applyChanges(db: Db, profileId: string, input: unknown): Promise<{ applied: number; hidden: number }> {
  const [row, record, blocklist, before] = await Promise.all([
    db.profile.findUniqueOrThrow({ where: { id: profileId } }),
    loadRecord(db, profileId),
    loadBlocklist(db),
    countOpen(db, profileId),
  ]);
  if (!record || !Array.isArray(input) || input.length > 100) throw new TypeError("Mudanças inválidas.");
  // O que já foi feito à mão enquanto a proposta estava na tela não muda nada, e fica de fora.
  const changes = unique(input.flatMap((one) => readChange(one, record) ?? []));
  if (changes.length === 0) throw new InvalidInput({ changes: "O perfil já está assim. Marque pelo menos uma mudança." });

  const freed = withoutRules(row, blocklist, valuesOf(changes, "allow"));
  const base = { ...row, ...freed.change } as typeof row;
  const searchQueries = searchAfter(base.searchQueries as string[], changes);
  const conflict = clash(base.searchQueries as string[], changes);
  if (conflict) throw new InvalidInput({ changes: `Bloquear "${conflict.term}" esconderia a sua busca por ${conflict.query}. Desmarque o bloqueio ou marque a saída dela.` });
  for (const rule of freed.left) {
    const hidden = rule.kind === "term" && valuesOf(changes, "add").find((query) => hasTerm(query, rule.value));
    if (hidden) throw new InvalidInput({ changes: `A regra que bloqueia "${rule.value}" esconderia a busca nova por ${hidden}. Marque também a saída da regra.` });
  }
  if (searchQueries.length === 0) throw new InvalidInput({ changes: "A busca ficaria sem nenhum termo. Deixe pelo menos um." });
  if (searchQueries.length > MAX_QUERIES) throw new InvalidInput({ changes: `A busca vai até ${MAX_QUERIES} termos. Desmarque alguns.` });

  const data: Record<string, unknown> = { ...freed.change, searchQueries };
  const rules: LearnedRule[] = [];
  const add = (rule: object) => rules.push({ ...rule, id: randomUUID(), at: new Date().toISOString(), from: ORIGIN } as LearnedRule);
  let learned = freed.left;
  for (const change of changes) {
    if (change.kind === "block") add({ kind: "term", value: change.value });
    if (change.kind === "level") add({ kind: "level", value: change.value });
    if (change.kind === "avoid") add({ kind: "place", value: change.value });
    if (change.kind === "regimes") data.regimes = change.value;
    if (change.kind === "modes") data.workModes = change.value;
    if (change.kind === "location") data.location = change.value;
    if (change.kind === "age") data.maxAgeDays = change.value;
    if (change.kind === "floor") {
      const { period, cents, currency } = change;
      const floor = cents === null ? null : { cents, currency, period };
      if (floor) add({ kind: "floor", floor, before: floorOf(currentRules(base, blocklist), period) });
      else learned = learned.filter((rule) => rule.kind !== "floor" || rule.floor.period !== period);
      Object.assign(data, floorColumns(period, floor));
    }
  }
  learned = [...learned, ...rules];
  if (LEVELS.every((level) => learned.some((rule) => rule.kind === "level" && rule.value === level))) throw new InvalidInput({ changes: "Todos os níveis ficariam de fora. Desmarque pelo menos um." });
  if (learned.length > MAX_RULES) throw new InvalidInput({ changes: `São ${MAX_RULES} regras no máximo. Tire alguma em Perfis.` });

  const saved = await db.profile.update({ where: { id: profileId }, data: { ...data, learned: asJson(learned) } as Prisma.ProfileUpdateInput });
  await setSetting(db, undoKey(profileId), JSON.stringify({ before: pick(row), after: pick(saved) }));
  return { applied: changes.length, hidden: Math.max(0, before - (await countOpen(db, profileId))) };
}

/** Devolve o perfil ao que era antes do último ajuste. O que a pessoa mudou depois dele fica. */
export async function undoChanges(db: Db, profileId: string): Promise<void> {
  const saved = await getSetting(db, undoKey(profileId));
  if (!saved) throw new TypeError("Não há ajuste para desfazer.");
  const { before, after } = JSON.parse(saved) as { before: Fields; after: Fields };
  const row = await db.profile.findUniqueOrThrow({ where: { id: profileId } });
  const now = pick(row);
  const untouched = (names: readonly (keyof Fields)[]) => names.every((name) => JSON.stringify(now[name]) === JSON.stringify(after[name]));
  const data = Object.fromEntries(GROUPS.filter(untouched).flatMap((names) => names.map((name) => [name, before[name]])));
  const ids = (rules: readonly LearnedRule[]) => new Set(rules.map(({ id }) => id));
  const [had, got] = [ids(before.learned), ids(after.learned)];
  const later = now.learned.filter(({ id }) => !had.has(id) && !got.has(id));
  const learned = untouched(["learned"]) ? before.learned : [...before.learned.filter(({ id }) => ids(now.learned).has(id) || !got.has(id)), ...later];
  await db.profile.update({ where: { id: profileId }, data: { ...data, learned: asJson(learned) } as Prisma.ProfileUpdateInput });
  await deleteSettings(db, [undoKey(profileId)]);
}
