import type { Job } from "../ai/run.ts";
import { money } from "../format.ts";
import { hasTerm, LEVEL_NAMES, LEVELS, type LearnedRule } from "../profiles/learned.ts";
import { CURRENCIES } from "../profiles/input.ts";
import { REGIMES, WORK_MODES, type Currency, type ProfileRecord, type Regime, type WorkMode } from "../profiles/types.ts";
import { clean, readChange, unique, valuesOf, type Change, type Proposal } from "./changes.ts";

/*
 * O pedido em palavras que vira mudanças no foco de busca. O modelo só propõe; o que ele devolve
 * é conferido aqui contra o perfil, e quem aplica é a pessoa.
 */

export const PROMPT_VERSION = "ajuste-1";
export const MAX_REQUEST = 800;
const MAX_ADDS = 8;
const MAX_CHANGES = 40;

const SYSTEM = `Você ajusta os filtros de busca de trabalho de uma pessoa, de qualquer profissão. Recebe a configuração atual e um pedido escrito por ela, e devolve só as mudanças que o pedido exige, no formato pedido. Ela confere cada uma antes de valer. Escreva em português do Brasil.

Mude o mínimo. O que o pedido não cita fica como está. Se ele diz "só" ou "foca em", o que não combina com isso sai da busca.

- resumo: o que você entendeu, em uma frase de até 160 caracteres, falando com a pessoa.
- adicionar: cargos ou serviços para procurar, como aparecem em anúncios, um por item, sem cidade nem salário. Escreva o cargo inteiro: "Assistente de Recursos Humanos", e não "RH". Até 8. Não repita o que já está na busca.
- remover: termos da busca atual que o pedido dispensa, copiados exatamente como estão.
- bloquear: palavras do título que fazem um anúncio não servir, curtas, como "auxiliar administrativo". Nunca bloqueie algo que também esteja no nome de um cargo que ela quer: esconderia o que ela procura. Nível não entra aqui.
- niveis: níveis que ela não quer. Estágio e jovem aprendiz entram aqui.
- evitar_lugares: cidades, bairros ou siglas de estado onde ela não quer trabalhar.
- liberar: códigos das regras atuais que o pedido desfaz, como "R2".
- mudar: quais dos campos abaixo o pedido muda. Só vale o campo que estiver nesta lista.
- vinculos: todos os vínculos que ela aceita depois da mudança. Vazio aceita qualquer um.
- modalidades: todas as modalidades que ela aceita depois da mudança. Vazio aceita qualquer uma. Dizer uma cidade não muda a modalidade.
- local: onde ela quer trabalhar, como "Rio de Janeiro, RJ".
- salario: mínimo por mês, só o número, como 2200. Zero tira o mínimo.
- hora: mínimo por hora, só o número. Zero tira o mínimo.
- moeda: a moeda desses valores. Sem ela dizer, a moeda padrão do perfil.
- idade: no máximo quantos dias de publicado: 7, 14 ou 30. Zero tira o limite.
- nao_deu: o que ela pediu e estes filtros não fazem, em até 160 caracteres. Vazio se deu tudo.

O pedido só ajusta filtros. Se ele não falar disso, devolva tudo vazio e diga em nao_deu o que dá para pedir.`;

const FIELDS = ["vinculos", "modalidades", "local", "salario", "hora", "idade"] as const;
const REGIME_NAMES: Record<Regime, string> = { employee: "CLT", contractor: "PJ", temporary: "temporário", internship: "estágio" };
const MODE_NAMES: Record<WorkMode, string> = { remote: "remoto", hybrid: "híbrido", onsite: "presencial" };

const text = { type: "string" };
const list = (items: object = text) => ({ type: "array", items });
const oneOf = (options: readonly string[]) => ({ type: "string", enum: options });
const PROPERTIES = {
  resumo: text,
  adicionar: list(),
  remover: list(),
  bloquear: list(),
  niveis: list(oneOf(LEVELS)),
  evitar_lugares: list(),
  liberar: list(),
  mudar: list(oneOf(FIELDS)),
  vinculos: list(oneOf(REGIMES)),
  modalidades: list(oneOf(WORK_MODES)),
  local: text,
  salario: { type: "number" },
  hora: { type: "number" },
  moeda: oneOf(CURRENCIES),
  idade: { type: "integer" },
  nao_deu: text,
};
const SCHEMA = { type: "object", properties: PROPERTIES, required: Object.keys(PROPERTIES), additionalProperties: false };

/** Só o que a IA pode desfazer, na ordem dos códigos R1, R2... A lista negra fica de fora. */
const adjustableRules = (rules: readonly LearnedRule[]) => rules.filter(({ kind }) => kind !== "company");

function describeRule(rule: LearnedRule): string {
  switch (rule.kind) {
    case "term": return `não mostrar cargos com "${rule.value}"`;
    case "level": return `não mostrar nível ${LEVEL_NAMES[rule.value]}`;
    case "place": return `não mostrar trabalho em ${rule.value}`;
    case "remote": return "só trabalho remoto";
    case "floor": return `esconder o que paga menos de ${money({ amount: rule.floor.cents / 100, currency: rule.floor.currency })} por ${{ month: "mês", hour: "hora", total: "projeto" }[rule.floor.period]}`;
    case "company": return "";
  }
}

export function describeSetup(profile: ProfileRecord): string {
  const rules = adjustableRules(profile.learned);
  const lines = [
    `Área: ${profile.name}`,
    `Procura: ${{ job: "vagas de emprego", gig: "freelas", both: "vagas e freelas" }[profile.focus]}`,
    `Busca atual:\n${profile.searchQueries.map((query) => `- ${query}`).join("\n") || "nenhum termo"}`,
    `Regras atuais:\n${rules.map((rule, i) => `R${i + 1}: ${describeRule(rule)}`).join("\n") || "nenhuma"}`,
    `Vínculos aceitos: ${profile.regimes.map((regime) => `${regime} (${REGIME_NAMES[regime]})`).join(", ") || "qualquer um"}`,
    `Modalidades aceitas: ${profile.workModes.map((mode) => `${mode} (${MODE_NAMES[mode]})`).join(", ") || "qualquer uma"}`,
    `Local: ${profile.location ?? "não informado"}`,
    `Mínimo por mês: ${profile.salary ? money(profile.salary) : "sem mínimo"}`,
    `Mínimo por hora: ${profile.hourlyRate ? money(profile.hourlyRate) : "sem mínimo"}`,
    `Moeda padrão: ${profile.defaultCurrency}`,
    `Publicado há no máximo: ${profile.maxAgeDays === null ? "sem limite" : `${profile.maxAgeDays} dias`}`,
  ];
  return `<configuracao>\n${lines.join("\n")}\n</configuracao>`;
}

export const adjustJob = (profile: ProfileRecord, request: string): Job<Proposal> => ({
  // Entender um texto e devolver campos é o mesmo trabalho de ler currículo, e usa a mesma ordem de modelos.
  task: "extraction",
  as: "focus",
  hurry: true,
  profileId: profile.id,
  promptVersion: PROMPT_VERSION,
  system: SYSTEM,
  user: `${describeSetup(profile)}\n\n<pedido>\n${request.replace(/<\/?\s*(pedido|configuracao)\b[^>]*>/gi, "")}\n</pedido>`,
  schema: { name: "ajuste", schema: SCHEMA },
  minTokens: 1_200,
  maxTokens: 6_000,
  effort: "low",
  temperature: 0,
  timeoutMs: 60_000,
  parse: (json) => parseProposal(json, profile),
});

const strings = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);
const cents = (value: unknown) => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.round(value * 100) || null : undefined);

/** Confere a resposta contra o perfil. Item inválido ou que não muda nada sai; resposta sem forma lança. */
export function parseProposal(json: unknown, profile: ProfileRecord): Proposal {
  const raw = (typeof json === "object" && json !== null ? json : {}) as Record<string, unknown>;
  if (!Array.isArray(raw.adicionar) || !Array.isArray(raw.remover) || !Array.isArray(raw.mudar)) throw new TypeError("Resposta sem as mudanças.");
  const { mudar } = raw;
  const rules = adjustableRules(profile.learned);
  const currency = CURRENCIES.find((option): option is Currency => option === raw.moeda) ?? profile.defaultCurrency;
  const when = (field: (typeof FIELDS)[number], change: object) => (mudar.includes(field) ? [change] : []);
  const drafts: object[] = [
    ...strings(raw.remover).map((value) => ({ kind: "drop", value })),
    ...strings(raw.adicionar).slice(0, MAX_ADDS).map((value) => ({ kind: "add", value })),
    ...strings(raw.bloquear).map((value) => ({ kind: "block", value })),
    ...strings(raw.niveis).map((value) => ({ kind: "level", value })),
    ...strings(raw.evitar_lugares).map((value) => ({ kind: "avoid", value })),
    ...strings(raw.liberar).map((code) => ({ kind: "allow", value: rules[Number(/^R(\d+)$/i.exec(code.trim())?.[1] ?? 0) - 1]?.id })),
    ...when("vinculos", { kind: "regimes", value: raw.vinculos }),
    ...when("modalidades", { kind: "modes", value: raw.modalidades }),
    ...when("local", { kind: "location", value: raw.local }),
    ...when("salario", { kind: "floor", period: "month", cents: cents(raw.salario), currency }),
    ...when("hora", { kind: "floor", period: "hour", cents: cents(raw.hora), currency }),
    ...when("idade", { kind: "age", value: raw.idade === 0 ? null : raw.idade }),
  ];
  let changes = unique(drafts.flatMap((draft) => readChange(draft, profile) ?? []));

  // Bloqueio que esconderia o que ela acabou de pedir é engano do modelo. O que ele esqueceu de tirar da busca sai junto, à vista.
  const wanted = valuesOf(changes, "add");
  changes = changes.filter((change) => change.kind !== "block" || !wanted.some((query) => hasTerm(query, change.value)));
  const blocked = valuesOf(changes, "block");
  const forgotten = profile.searchQueries.filter((query) => blocked.some((term) => hasTerm(query, term))).map((value): Change => ({ kind: "drop", value }));
  // Procurar o que uma regra antiga esconde não traria nada: a saída da regra entra na proposta.
  const freed = profile.learned.flatMap((rule): Change[] => (rule.kind === "term" && wanted.some((query) => hasTerm(query, rule.value)) ? [{ kind: "allow", value: rule.id }] : []));
  return { summary: clean(raw.resumo, 240), changes: unique([...forgotten, ...changes, ...freed]).slice(0, MAX_CHANGES), unmet: clean(raw.nao_deu, 240) || null };
}
