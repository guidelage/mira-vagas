import { randomUUID } from "node:crypto";
import type { Prisma } from "../../generated/prisma/client.ts";
import type { Db } from "../db/client.ts";
import { dropSearches, floorOf, giveBack, hasTerm, LEVELS, prune, sameFloor, type Floor, type LearnedRule } from "../profiles/learned.ts";
import { InvalidInput, readForm } from "../profiles/input.ts";
import { currentRules, loadRecord } from "../profiles/profiles.ts";
import type { WorkMode } from "../profiles/types.ts";
import { blockCompany, loadBlocklist, unblockCompany } from "./blocklist.ts";
import { normalize } from "./normalize.ts";
import { isIn } from "../places.ts";
import { reachOf } from "./reach.ts";
import { loadScreen, payOf, SCREENED } from "./screen.ts";

/*
 * O 👎 que vira regra. A pessoa confirma o que a tela sugeriu, a regra entra no perfil do
 * anúncio, e desfazer devolve o que havia antes. Em Perfis ela ainda pode corrigir ou tirar
 * qualquer uma.
 */

export const MAX_RULES = 200;
type TermRule = Extract<LearnedRule, { kind: "term" }>;
type Form = ReturnType<typeof readForm>;
export const asJson = (value: unknown) => value as Prisma.InputJsonValue;
const quoted = (items: readonly string[]) => new Intl.ListFormat("pt-BR").format(items.map((item) => `"${item}"`));

function checkTerm(form: Form, field: string, term: string) {
  if (normalize(term).length < 3) form.fail(field, `"${term}" é curto demais e esconderia quase tudo.`);
}
/** Bloquear o que a própria pessoa procura só com ela dizendo que é para tirar da busca. */
function checkOwn(form: Form, field: string, hidden: readonly string[], drop: boolean) {
  if (hidden.length > 0 && !drop) form.fail(field, `Isto esconderia a sua própria busca por ${quoted(hidden)}. Tire da busca junto ou use um termo mais específico.`);
}
function checkPlace(form: Form, field: string, place: string, own: string | null) {
  if (place && own && isIn(place, own)) form.fail(field, "É o lugar que está no seu perfil. Para mudar, abra Condições em Perfis.");
}

export interface Lesson {
  /** O que foi criado, para desfazer. */
  ids: string[];
  /** Quantas outras saíram da lista na hora. */
  hidden: number;
}

/**
 * Grava a regra que a pessoa confirmou. `input` traz só o campo da sugestão que estava na tela.
 * Com `dropSearches`, o que o termo bloqueado esconderia sai da busca junto, e volta com ele.
 */
export async function learn(db: Db, opportunityId: string, input: unknown): Promise<Lesson> {
  const ad = await db.opportunity.findUniqueOrThrow({ where: { id: opportunityId } });
  const before = await countOthers(db, ad);
  const profile = await db.profile.findUniqueOrThrow({ where: { id: ad.profileId } });
  const { learned, ...wants } = currentRules(profile, await loadBlocklist(db));
  const change: Prisma.ProfileUpdateInput = {};
  const drafts: object[] = [];
  const form = readForm(input);
  const raw = (input ?? {}) as Record<string, unknown>;

  if ("terms" in raw) {
    const terms = form.list("terms", 60, true);
    if (terms.length === 0) form.fail("terms", "Escolha ou escreva pelo menos um termo.");
    for (const term of terms) checkTerm(form, "terms", term);
    const { left, removed } = dropSearches(profile.searchQueries as string[], terms);
    checkOwn(form, "terms", removed.flat().map(({ query }) => query), raw.dropSearches === true);
    if (removed.flat().length > 0) change.searchQueries = left;
    for (const [i, term] of terms.entries()) drafts.push({ kind: "term", value: term.toLocaleLowerCase("pt-BR"), ...(removed[i]?.length && { removed: removed[i] }) });
  }
  if ("levels" in raw) {
    const levels = form.options("levels", LEVELS);
    if (levels.length === 0) form.fail("levels", "Escolha pelo menos um nível.");
    if (levels.length === LEVELS.length) form.fail("levels", "Deixe pelo menos um nível de fora.");
    for (const value of levels) drafts.push({ kind: "level", value });
  }
  if ("place" in raw) {
    const place = form.required("place", 80, "Escreva a cidade ou a sigla do estado.").replace(/\s+/g, " ");
    checkPlace(form, "place", place, profile.location);
    drafts.push({ kind: "place", value: place });
  }
  if (raw.remote === true) {
    drafts.push({ kind: "remote", before: wants.workModes });
    change.workModes = ["remote"] satisfies WorkMode[];
  }
  if ("floor" in raw) {
    const pay = payOf(ad);
    const cents = form.money("floor", "Escreva um valor maior que zero.");
    if (cents === null) form.fail("floor", "Escreva o mínimo que vale a pena, como 2.000.");
    if (!pay) form.fail("floor", "O anúncio não informa valor para comparar.");
    if (pay && cents) {
      const period: Floor["period"] = pay.period === "year" ? "month" : pay.period;
      const offered = Math.round((pay.period === "year" ? pay.amount / 12 : pay.amount) * 100);
      if (cents <= offered) form.fail("floor", "Ponha um valor acima do que este anúncio paga, senão ele continua passando.");
      const floor: Floor = { cents, currency: pay.currency, period };
      drafts.push({ kind: "floor", floor, before: floorOf(wants, period) });
      Object.assign(change, floorColumns(period, floor));
    }
  }
  if ("company" in raw) {
    const company = form.required("company", 100, "Escreva a empresa ou o site.");
    if (company) drafts.push({ kind: "company", value: company });
  }
  form.done(null);

  // O termo já bloqueado que agora tira algo da busca dá lugar ao novo, com o que os dois tiraram.
  const renewed = new Set<string>();
  for (const draft of drafts as LearnedRule[]) {
    if (draft.kind !== "term" || !draft.removed) continue;
    for (const rule of learned) if (keyOf(rule) === keyOf(draft)) {
      renewed.add(rule.id);
      draft.removed.push(...((rule as TermRule).removed ?? []));
    }
  }
  const known = new Set(learned.filter(({ id }) => !renewed.has(id)).map(keyOf));
  const rules = drafts
    .map((draft) => ({ ...draft, id: randomUUID(), at: new Date().toISOString(), from: { id: ad.id, title: ad.title.slice(0, 120) } }) as LearnedRule)
    .filter((rule) => !known.has(keyOf(rule)) && known.add(keyOf(rule)));
  if (rules.length === 0) throw new InvalidInput({ rule: "Essa regra já está no seu perfil." });
  const stored = prune(profile.learned as unknown as LearnedRule[], learned).filter(({ id }) => !renewed.has(id));
  if (stored.length + rules.length > MAX_RULES) throw new InvalidInput({ rule: `São ${MAX_RULES} regras no máximo. Tire alguma em Perfis.` });

  // A lista negra primeiro: se ela recusar o nome, o perfil fica como estava.
  for (const rule of rules) if (rule.kind === "company") rule.value = await blockCompany(db, rule.value);
  await db.profile.update({ where: { id: profile.id }, data: { ...change, learned: asJson([...stored, ...rules]) } });
  return { ids: rules.map(({ id }) => id), hidden: Math.max(0, before - (await countOthers(db, ad))) };
}

type RuleProfile = Parameters<typeof currentRules>[0] & { searchQueries: unknown };

/**
 * O perfil sem estas regras: devolve o que elas mudaram, a não ser que a pessoa já tenha mudado de
 * novo. A lista negra vale para todos os perfis e fica com quem chamou.
 */
export function withoutRules(profile: RuleProfile, blocklist: readonly string[], ids: readonly string[]): { change: Prisma.ProfileUpdateInput; left: LearnedRule[]; gone: LearnedRule[] } {
  const { learned, ...wants } = currentRules(profile, blocklist);
  const change: Prisma.ProfileUpdateInput = {};
  const gone = learned.filter(({ id }) => ids.includes(id));
  let left = prune(profile.learned as unknown as LearnedRule[], learned).filter(({ id }) => !ids.includes(id));
  let queries = profile.searchQueries as string[];
  for (const rule of gone) {
    if (rule.kind === "remote") change.workModes = rule.before;
    if (rule.kind === "floor" && sameFloor(rule.floor, floorOf(wants, rule.floor.period))) Object.assign(change, floorColumns(rule.floor.period, rule.before));
    if (rule.kind !== "term") continue;
    for (const one of rule.removed ?? []) {
      // Outro bloqueio ainda a esconde: ela espera por ele, em vez de voltar para uma busca que não mostra nada.
      const holder = left.find((other): other is TermRule => other.kind === "term" && hasTerm(one.query, other.value));
      if (holder) left = left.map((other) => (other === holder ? { ...holder, removed: [...(holder.removed ?? []), one] } : other));
      else queries = giveBack(queries, [one]);
    }
  }
  if (queries !== profile.searchQueries) change.searchQueries = queries;
  return { change, left, gone };
}

/** Tira as regras e devolve o que elas mudaram. */
export async function forget(db: Db, profileId: string, ids: readonly string[]): Promise<void> {
  const profile = await db.profile.findUniqueOrThrow({ where: { id: profileId } });
  const { change, left, gone } = withoutRules(profile, await loadBlocklist(db), ids);
  for (const rule of gone) if (rule.kind === "company") await unblockCompany(db, rule.value);
  await db.profile.update({ where: { id: profileId }, data: { ...change, learned: asJson(left) } });
}

/** Corrige uma regra em Perfis, sem perder de onde ela veio. `input` traz `value` e, no conflito com a busca, `dropSearches`. */
export async function editRule(db: Db, profileId: string, ruleId: string, input: unknown): Promise<void> {
  const [profile, blocklist] = await Promise.all([db.profile.findUniqueOrThrow({ where: { id: profileId } }), loadBlocklist(db)]);
  const { learned } = currentRules(profile, blocklist);
  const rule = learned.find(({ id }) => id === ruleId);
  if (!rule || rule.kind === "remote") throw new TypeError("Regra desconhecida.");
  const form = readForm(input);
  const change: Prisma.ProfileUpdateInput = {};
  let next: LearnedRule = rule;

  if (rule.kind === "term") {
    const value = form.required("value", 60, "Escreva o termo.").replace(/[\s,;]+/g, " ").toLocaleLowerCase("pt-BR");
    if (value) checkTerm(form, "value", value);
    const queries = profile.searchQueries as string[];
    const { left, removed: [removed = []] } = dropSearches(giveBack(queries, rule.removed ?? []), value ? [value] : []);
    const fresh = removed.flatMap(({ query }) => (queries.includes(query) ? query : []));
    checkOwn(form, "value", fresh, (input as { dropSearches?: unknown } | null)?.dropSearches === true);
    change.searchQueries = left;
    next = { ...rule, value, removed };
  } else if (rule.kind === "level") {
    next = { ...rule, value: form.option("value", LEVELS) };
  } else if (rule.kind === "place") {
    const value = form.required("value", 80, "Escreva a cidade ou a sigla do estado.").replace(/\s+/g, " ");
    checkPlace(form, "value", value, profile.location);
    next = { ...rule, value };
  } else if (rule.kind === "company") {
    next = { ...rule, value: form.required("value", 100, "Escreva a empresa ou o site.") };
  } else {
    const cents = form.money("value", "Escreva um valor maior que zero.");
    if (cents === null) form.fail("value", "Escreva o mínimo que vale a pena, como 2.000.");
    const floor = { ...rule.floor, cents: cents ?? rule.floor.cents };
    Object.assign(change, floorColumns(floor.period, floor));
    next = { ...rule, floor };
  }
  if (learned.some((other) => other !== rule && keyOf(other) === keyOf(next))) form.fail("value", "Essa regra já está no seu perfil.");
  form.done(null);

  if (rule.kind === "company" && next.kind === "company" && keyOf(next) !== keyOf(rule)) {
    try {
      next.value = await blockCompany(db, next.value);
    } catch (error) {
      if (error instanceof InvalidInput) throw new InvalidInput({ value: error.fields.company ?? error.message });
      throw error;
    }
    await unblockCompany(db, rule.value);
  }
  const rules = prune(profile.learned as unknown as LearnedRule[], learned).map((other) => (other.id === rule.id ? next : other));
  await db.profile.update({ where: { id: profileId }, data: { ...change, learned: asJson(rules) } });
}

export const keyOf = (rule: LearnedRule) =>
  rule.kind === "remote" ? rule.kind : rule.kind === "floor" ? `floor ${rule.floor.cents} ${rule.floor.currency} ${rule.floor.period}` : `${rule.kind} ${normalize(rule.value)}`;

/** Projeto fechado não tem mínimo no perfil: o piso dele fica só na regra. */
export function floorColumns(period: Floor["period"], floor: Floor | null): Prisma.ProfileUpdateInput {
  const [cents, currency] = [floor?.cents ?? null, floor?.currency ?? null];
  if (period === "month") return { salaryMinCents: cents, salaryCurrency: currency };
  return period === "hour" ? { hourlyRateMinCents: cents, hourlyRateCurrency: currency } : {};
}

const countOthers = (db: Db, { id, profileId }: { id: string; profileId: string }) => countOpen(db, profileId, id);

/** Quantas estão na lista de decidir, ao alcance do perfil. */
export async function countOpen(db: Db, profileId: string, except?: string): Promise<number> {
  const [profile, screen, rows] = await Promise.all([
    loadRecord(db, profileId),
    loadScreen(db, profileId),
    db.opportunity.findMany({ where: { profileId, archivedAt: null, stage: { in: ["found", "triaged"] } }, select: SCREENED }),
  ]);
  return screen(rows).shown.filter((row) => row.id !== except && (!profile || reachOf(profile, row) !== "away")).length;
}
