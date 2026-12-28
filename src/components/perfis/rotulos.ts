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
