import { money } from "@/lib/format";
import { LEVEL_NAMES, type LearnedRule } from "@/lib/profiles/learned";
import type { FeedbackReason } from "@/lib/opportunities/types";
import type { Currency, FactCategory, Focus, Regime, WorkMode } from "@/lib/profiles/types";

/** Capítulos do prontuário, na ordem em que se lê um currículo. */
export const CAPITULOS: Record<FactCategory, string> = {
  experience: "Experiência",
  result: "Resultados",
  project: "Projetos e trabalhos",
  skill: "Habilidades",
  certification: "Registros e certificações",
  education: "Formação",
  preference: "Preferências",
};

/** Nestes capítulos um número faz falta, e a tela diz quando ele não existe. */
export const PEDE_METRICA: ReadonlySet<FactCategory> = new Set(["experience", "result", "project"]);

/** Um exemplo por capítulo, cada um de uma profissão. */
export const EXEMPLOS: Record<FactCategory, { fato: string; evidencia: string; metrica: string }> = {
  experience: { fato: "Plantão em UTI adulto", evidencia: "3 anos, 12 leitos por turno", metrica: "12 leitos" },
  result: { fato: "Redução do custo de frota", evidencia: "4 contratos renegociados em 2024", metrica: "−18%" },
  project: { fato: "Site de reservas", evidencia: "Entregue em 6 semanas para uma pousada", metrica: "1.200 reservas" },
  skill: { fato: "Excel avançado", evidencia: "Power Query em 6 rotinas ativas", metrica: "6 rotinas" },
  certification: { fato: "CREA ativo", evidencia: "CREA-RJ, desde 2019", metrica: "7 anos de registro" },
  education: { fato: "Licenciatura em Letras", evidencia: "Diploma de 2018", metrica: "3.200 horas" },
  preference: { fato: "Prazo da primeira entrega", evidencia: "5 dias úteis", metrica: "5 dias" },
};

/** O nome da escolha e o que muda com ela. */
export const FOCOS: Record<Focus, { nome: string; efeito: string }> = {
  job: { nome: "Só vagas", efeito: "Freelas, valor por hora e fontes só de freela ficam de fora." },
  gig: { nome: "Só freelas", efeito: "Vagas, salário, vínculo e fontes só de vaga ficam de fora." },
  both: { nome: "Vagas e freelas", efeito: "Aparecem os dois, de todas as fontes." },
};

export const VINCULOS: Record<Regime, string> = {
  employee: "CLT",
  contractor: "PJ",
  temporary: "Temporário",
  internship: "Estágio",
};

export const MODALIDADES: Record<WorkMode, string> = {
  remote: "Remoto",
  hybrid: "Híbrido",
  onsite: "Presencial",
};

export const MOEDAS: Record<Currency, string> = { BRL: "Real (R$)", USD: "Dólar (US$)", EUR: "Euro (€)" };
export const SIMBOLOS: Record<Currency, string> = { BRL: "R$", USD: "US$", EUR: "€" };

/** O botão "Adicionar fato", que está sempre na tela e recebe o foco de quem some. */
export const ADICIONAR = "adicionar-fato";

/** Por que não serviu. O banco guarda o código; o texto pode mudar sem quebrar os Evals. */
export const MOTIVOS: Record<FeedbackReason, string> = {
  out_of_area: "Fora da minha área",
  low_pay: "Valor baixo",
  location: "Local não serve",
  seniority: "Senioridade errada",
  scam: "Parece golpe",
};

/** Diz o que a pessoa procura e o termo esconderia. Só vale tirando os dois juntos. */
export function textoDoConflito(conflitos: readonly string[], busca: readonly string[]): string {
  const nomes = new Intl.ListFormat("pt-BR").format(conflitos.map((termo) => `"${termo}"`));
  const vazia = conflitos.length === busca.length ? " A busca fica sem nenhum termo, e a coleta para até você pôr outro." : "";
  return `${conflitos.length === 1 ? "Conflita com um termo da sua busca" : "Conflita com termos da sua busca"}: ${nomes}. Para bloquear, ${conflitos.length === 1 ? "ele precisa" : "eles precisam"} sair dela.${vazia}`;
}
export const TIRAR_E_BLOQUEAR = "Remover da busca e bloquear termo";

/** A regra em uma frase curta, igual na folha da vaga e no perfil. */
export function textoDaRegra(regra: LearnedRule): string {
  switch (regra.kind) {
    case "term":
      return `sem cargos com "${regra.value}"`;
    case "level":
      return `sem vagas de nível ${LEVEL_NAMES[regra.value]}`;
    case "place":
      return `sem trabalho em ${regra.value}`;
    case "remote":
      return "só trabalho remoto";
    case "company":
      return `${regra.value} na lista negra`;
    case "floor":
      return `mínimo de ${money({ amount: regra.floor.cents / 100, currency: regra.floor.currency })} por ${{ month: "mês", hour: "hora", total: "projeto" }[regra.floor.period]}`;
  }
}

/** Até quantos dias de publicada uma vaga ainda interessa. */
export const IDADES = { none: "Sem limite", d7: "7 dias", d14: "14 dias", d30: "30 dias" };
