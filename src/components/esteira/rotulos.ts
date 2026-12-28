import type { BoardStage, Total } from "@/lib/opportunities/stages";
import { money } from "@/lib/format";

export const ETAPAS: Record<BoardStage, { nome: string; vazio: string }> = {
  found: { nome: "Encontrada", vazio: "O que a coleta trouxer e ainda não tiver nota." },
  triaged: { nome: "Triada", vazio: "O que já tem nota e espera a sua decisão." },
  material_ready: { nome: "Material pronto", vazio: "Currículo ou proposta pronto para enviar." },
  sent: { nome: "Enviada", vazio: "O que você enviou e espera resposta." },
  interview: { nome: "Entrevista", vazio: "Quem respondeu e quer conversar." },
  closed: { nome: "Fechada", vazio: "O que terminou, com ou sem acordo." },
};

/** "R$ 52.400 por mês", "R$ 4.800 em projetos", "US$ 35 a US$ 70 por hora" */
export function textoDoTotal({ currency, period, amount, upTo }: Total): string {
  const valor = money({ amount, currency });
  const faixa = upTo === null ? valor : `${valor} a ${money({ amount: upTo, currency })}`;
  return `${faixa} ${{ month: "por mês", total: "em projetos", year: "por ano", hour: "por hora" }[period]}`;
}

export const MOEDAS = [
  { valor: "BRL", rotulo: "Em reais", grupo: "moeda" },
  { valor: "USD", rotulo: "Em dólares", grupo: "moeda" },
  { valor: "EUR", rotulo: "Em euros", grupo: "moeda" },
] as const;
