import { Currency, FactCategory } from "../../generated/prisma/enums.ts";
import { endsBeforeStart, parseMonth } from "./period.ts";
import { FOCUSES, MAX_AGES, REGIMES, WORK_MODES, type Focus } from "./types.ts";

/*
 * O que chega dos formulários. Cada leitor devolve o valor pronto para o banco ou
 * lança InvalidInput com um recado por campo, que a tela mostra embaixo dele.
 * Nada aqui conhece profissão: categoria, vínculo e modalidade servem a qualquer uma.
 */

export type Errors = Record<string, string>;

export class InvalidInput extends Error {
  readonly fields: Errors;
  constructor(fields: Errors) {
    super(Object.values(fields).join(" "));
    this.name = "InvalidInput";
    this.fields = fields;
  }
}

/** Teto do inteiro de 32 bits que guarda centavos, com folga. */
const MAX_CENTS = 2_000_000_000;
const MAX_ITEMS = 40;

/** "9.000", "9000,50", "R$ 9 000" ou "9,000.50", em centavos. O que não der para ler é `null`. */
export function parseMoney(text: string): number | null {
  const plain = text.replace(/\s/g, "").replace(/^(R\$|US\$|\$|€)/i, "");
  const match =
    /^(\d+|\d{1,3}(?:\.\d{3})+)(?:,(\d{1,2}))?$/.exec(plain) ?? /^(\d+|\d{1,3}(?:,\d{3})+)(?:\.(\d{1,2}))?$/.exec(plain);
  if (!match?.[1]) return null;
  return Number(match[1].replace(/\D/g, "")) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

/** Separa por linha (e por vírgula, se pedido), tira marcador e repetido. */
export function splitList(text: string, commas: boolean): string[] {
  const seen = new Set<string>();
  return text
    .split(commas ? /[\n,;]/ : /\n/)
    .map((item) => item.replace(/^\s*[-•*]\s+/, "").replace(/\s+/g, " ").trim())
    .filter((item) => {
      const key = item.toLocaleLowerCase("pt-BR");
      return item !== "" && !seen.has(key) && seen.add(key);
    });
}

/** Os leitores de campo, para qualquer formulário do MiraVagas. */
export function readForm(input: unknown) {
  const raw = (typeof input === "object" && input !== null ? input : {}) as Record<string, unknown>;
  const errors: Errors = {};
  const text = (field: string) => (typeof raw[field] === "string" ? raw[field].trim() : "");

  const optional = (field: string, max: number) => {
    const value = text(field);
    if (value.length > max) errors[field] = `Use até ${max} caracteres. Agora são ${value.length}.`;
    return value || null;
  };
  return {
    optional,
    required(field: string, max: number, missing: string): string {
      const value = optional(field, max);
      if (!value) errors[field] = missing;
      return value ?? "";
    },
    list(field: string, max: number, commas: boolean): string[] {
      const items = splitList(text(field), commas);
      const long = items.find((item) => item.length > max);
      if (long) errors[field] = `Cada item vai até ${max} caracteres. Encurte "${long.slice(0, 24)}…".`;
      if (items.length > MAX_ITEMS) errors[field] = `Use até ${MAX_ITEMS} itens. Agora são ${items.length}.`;
      return items;
    },
    option<T extends string>(field: string, options: readonly T[]): T {
      const found = options.find((option) => option === raw[field]);
      if (!found) errors[field] = "Escolha uma opção da lista.";
      return found ?? (options[0] as T);
    },
    /** Na ordem oficial, e só o que existe. */
    options<T extends string>(field: string, options: readonly T[]): T[] {
      const sent = Array.isArray(raw[field]) ? (raw[field] as unknown[]) : [];
      if (sent.some((value) => !options.includes(value as T))) errors[field] = "Escolha uma opção da lista.";
      return options.filter((option) => sent.includes(option));
    },
    money(field: string, onZero = "Deixe vazio se não houver mínimo."): number | null {
      const value = text(field);
      if (!value) return null;
      const cents = parseMoney(value);
      if (cents === null) errors[field] = "Escreva só o valor, como 9.000 ou 110,50.";
      else if (cents === 0) errors[field] = onZero;
      else if (cents > MAX_CENTS) errors[field] = "O valor passa do limite de 20 milhões.";
      return cents;
    },
    month(field: string): string | null {
      const value = text(field);
      if (!value) return null;
      const month = parseMonth(value);
      if (!month) errors[field] = "Escreva como 2019 ou 03/2019.";
      return month;
    },
    fail(field: string, message: string) {
      errors[field] ??= message;
    },
    done<T>(value: T): T {
      if (Object.keys(errors).length > 0) throw new InvalidInput(errors);
      return value;
    },
  };
}

export const CURRENCIES = Object.values(Currency);

export function parseIdentity(input: unknown) {
  const form = readForm(input);
  return form.done({
    name: form.required("name", 60, "Dê um nome ao perfil, como Enfermagem ou Auditoria."),
    headline: form.optional("headline", 140),
  });
}

export function parseFocus(value: unknown): Focus {
  const focus = FOCUSES.find((option) => option === value);
  if (!focus) throw new InvalidInput({ focus: "Escolha uma opção da lista." });
  return focus;
}

export function parseNewProfile(input: unknown) {
  const { focus = "both" } = (input ?? {}) as Record<string, unknown>;
  return { ...parseIdentity(input), focus: parseFocus(focus) };
}

/** O formulário só mostra o que é do foco. O que ficou de fora não vem, e por isso não é apagado. */
export function parseTerms(input: unknown, focus: Focus) {
  const form = readForm(input);
  const minimum = (field: "salary" | "hourlyRate") => {
    const cents = form.money(field);
    const currency = form.option(`${field}Currency`, CURRENCIES);
    return { cents, currency: cents === null ? null : currency };
  };
  const salary = focus === "gig" ? null : minimum("salary");
  const hourlyRate = focus === "job" ? null : minimum("hourlyRate");
  return form.done({
    workModes: form.options("workModes", WORK_MODES),
    location: form.optional("location", 80),
    defaultCurrency: form.option("defaultCurrency", CURRENCIES),
    ...(salary && { regimes: form.options("regimes", REGIMES), salaryMinCents: salary.cents, salaryCurrency: salary.currency }),
    ...(hourlyRate && { hourlyRateMinCents: hourlyRate.cents, hourlyRateCurrency: hourlyRate.currency }),
  });
}

export function parseSearch(input: unknown) {
  const form = readForm(input);
  const { maxAge } = (input ?? {}) as Record<string, unknown>;
  // Quem não manda o campo, como a API de antes, não muda o que está guardado.
  const age = maxAge === undefined ? {} : { maxAgeDays: maxAge === "none" ? null : Number(form.option("maxAge", MAX_AGES.map((days) => `d${days}`)).slice(1)) };
  return form.done({
    ...age,
    searchQueries: form.list("searchQueries", 60, true),
    skills: form.list("skills", 60, true),
    // Só por linha: a frase que descarta costuma ter vírgula.
    dealbreakers: form.list("dealbreakers", 140, false),
  });
}

export function parseResume(input: unknown) {
  const form = readForm(input);
  return form.done({ baseResume: form.optional("baseResume", 40_000) });
}

export function parseFact(input: unknown) {
  const form = readForm(input);
  const startedOn = form.month("start");
  const endedOn = form.month("end");
  if (startedOn && endedOn && endsBeforeStart(startedOn, endedOn)) form.fail("end", "O fim ficou antes do início.");
  return form.done({
    category: form.option("category", Object.values(FactCategory)),
    claim: form.required("claim", 120, "Diga o que você sabe, fez ou tem."),
    detail: form.required("detail", 300, "Diga o que comprova: tempo, quantidade, registro ou resultado."),
    metric: form.optional("metric", 40),
    organization: form.optional("organization", 80),
    startedOn,
    endedOn,
    origin: form.optional("origin", 500),
  });
}
