import { plain, toolNames, words } from "./words.ts";

/*
 * O documento, linha a linha, e a conferência de cada uma. Roda no servidor, depois
 * da IA, e no navegador, a cada tecla. Zero tokens.
 */

export const LINE_KINDS = ["title", "section", "role", "item", "text"] as const;
export type LineKind = (typeof LINE_KINDS)[number];

export interface Line {
  id: string;
  kind: LineKind;
  text: string;
  /** Fatos que sustentam a linha. */
  factIds: string[];
  /** Afirma algo sobre a pessoa? Saudação, pergunta e plano de trabalho não afirmam. */
  claim: boolean;
  /** Sem fato no banco, mas a pessoa leu e disse que está certo. Mudar o texto desfaz. */
  confirmed?: true | undefined;
}

/** Um fato confirmado, como a margem mostra e com tudo o que ele pode provar. */
export interface FactRef {
  id: string;
  label: string;
  /** O mesmo texto que a IA leu: só número que está aqui pode ir para o papel. */
  source: string;
}

export interface Review {
  /** "yours": quem garante é a pessoa. "neutral": não afirma nada sobre ela. */
  standing: "proven" | "unproven" | "yours" | "neutral";
  facts: FactRef[];
  problem: string | null;
}

export interface Ground {
  facts: ReadonlyMap<string, FactRef>;
  /** O anúncio: prazo e valor que estão nele podem ser repetidos quando a linha não fala da pessoa. */
  ad: string;
}

export function review(line: Line, { facts, ad }: Ground): Review {
  const linked = line.factIds.flatMap((id) => facts.get(id) ?? []);
  if (line.kind === "section" || !line.text.trim()) return { standing: "neutral", facts: [], problem: null };
  const problem = problemOf(line, linked, ad);
  if (problem) return line.confirmed ? { standing: "yours", facts: linked, problem: null } : { standing: "unproven", facts: linked, problem };
  return { standing: linked.length > 0 ? "proven" : "neutral", facts: linked, problem: null };
}

function problemOf(line: Line, linked: readonly FactRef[], ad: string): string | null {
  const claims = line.claim || TALKS_ABOUT_ME.test(plain(line.text));
  if (claims && linked.length === 0) return "Nenhum fato comprova";
  const source = linked.map((fact) => fact.source).join("\n") + (claims ? "" : `\n${ad}`);
  const allowed = allowedNumbers(source);
  const loose = quantities(claims ? line.text : withoutCounting(line.text)).find((number) => !allowed.has(number));
  if (loose === undefined) {
    // O jeito mais fácil de subir a nota ATS é citar um sistema que a pessoa nunca usou.
    const known = new Set(words(source));
    const tool = claims ? toolNames(line.text).find((name) => words(name).some((word) => !known.has(word))) : undefined;
    return tool ? `${tool} não está no fato` : null;
  }
  const shown = loose.toLocaleString("pt-BR", { useGrouping: loose >= 10_000, maximumFractionDigits: 3 });
  return linked.length > 0 ? `O número ${shown} não está no fato` : `O número ${shown} não está no anúncio nem nos seus fatos`;
}

/** Rede de proteção: a IA pode dizer que uma linha é só conversa quando ela conta uma experiência. */
const TALKS_ABOUT_ME = new RegExp(
  "\\b(" +
    [
      "tenho (?!interesse|disponibilidade|disponivel|uma (pergunta|duvida)|duas (perguntas|duvidas))",
      "trabalhei", "trabalho (com|ha|em)", "minha experiencia", "anos de experiencia", "ja (fiz|entreguei|trabalhei|atuei|liderei)", "atuei", "liderei",
      "sou (formad|certificad|fluente|especialista)", "domino (o|a|os|as)?",
      "i have (?!a question|one question|two questions|some questions|availability|time)", "i ve (built|led|worked|done|delivered|managed|run|been)",
      "i (led|built|worked|managed|delivered|ran)", "my experience", "years of experience", "i( a)? m (a |an )?(certified|fluent|experienced|expert)",
    ].join("|") +
    ")",
);

/* ---------- Números ---------- */

const WORDS: Record<string, number> = {
  dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, quinze: 15, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, cem: 100,
  two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50,
};
/** "dez/2020" é o mês, e não dez. */
const WORD = new RegExp(`\\b(${Object.keys(WORDS).join("|")})\\b(?!\\s*[/.]?\\s*(de )?\\d{2,4})`, "g");

/** Em conversa, "os outros dois" é só jeito de falar. "Em dois dias" é promessa, e fica. */
const withoutCounting = (text: string) =>
  text.replace(/(?<!\p{L})\p{L}+(?!\p{L})(?!\s+(?:dias?|semanas?|meses|m[eê]s|horas?|anos?|reais|d[oó]lares|days?|weeks?|months?|hours?|years?|dollars))/giu, (word) => (WORDS[plain(word)] === undefined ? word : ""));

/** "1.200", "1,200" e "1200" são o mesmo; "99,4" e "99.4" também; "cinco" é 5. */
export function quantities(text: string): number[] {
  const digits = (text.match(/\d+(?:[.,]\d+)*/g) ?? []).map((found) => {
    if (/^\d{1,3}(?:[.,]\d{3})+$/.test(found)) return Number(found.replace(/[.,]/g, ""));
    const cut = Math.max(found.lastIndexOf(","), found.lastIndexOf("."));
    return cut < 0 ? Number(found) : Number(`${found.slice(0, cut).replace(/[.,]/g, "")}.${found.slice(cut + 1)}`);
  });
  const spelled = (text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().match(WORD) ?? []).map((word) => WORDS[word] ?? 0);
  return [...digits, ...spelled];
}

/** "40 mil" vale para "40.000", e "1,2 milhão" para "1.200.000". O ano também vale com dois dígitos. */
function allowedNumbers(source: string): Set<number> {
  const found = quantities(source);
  return new Set(found.flatMap((number) => [number, ...(number >= 1_000 ? [number / 1_000, number / 1_000_000] : []), ...(number >= 1_950 && number < 2_100 ? [number % 100] : [])]));
}

/* ---------- O texto corrido ---------- */

/** Como a pessoa cola em um site ou e-mail: sem marcação, com respiro entre as partes. */
export function toText(lines: readonly Pick<Line, "kind" | "text">[]): string {
  return lines
    .filter(({ text }) => text.trim())
    .map(({ kind, text }, i, all) => {
      const joined = i === 0 || (kind === "item" && all[i - 1]?.kind === "item");
      return `${joined ? (i === 0 ? "" : "\n") : "\n\n"}${kind === "item" ? "• " : ""}${text.trim()}`;
    })
    .join("");
}

/** Lê o que está no banco ou o que o navegador mandou. O que não tem forma de linha sai. */
export function parseLines(value: unknown): Line[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, MAX_LINES).flatMap((item: unknown, i): Line[] => {
    const raw = (typeof item === "object" && item !== null ? item : {}) as Record<string, unknown>;
    if (typeof raw.text !== "string") return [];
    return [{
      id: typeof raw.id === "string" && /^[\w-]{1,40}$/.test(raw.id) ? raw.id : `l${i + 1}`,
      kind: LINE_KINDS.find((kind) => kind === raw.kind) ?? "text",
      text: raw.text.replace(/\s*\n\s*/g, " ").slice(0, MAX_TEXT),
      factIds: Array.isArray(raw.factIds) ? raw.factIds.filter((id): id is string => typeof id === "string").slice(0, 12) : [],
      claim: raw.claim !== false,
      ...(raw.confirmed === true && { confirmed: true as const }),
    }];
  });
}

export const MAX_LINES = 120;
export const MAX_TEXT = 1_200;
