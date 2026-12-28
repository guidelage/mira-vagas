import { measures, type BoardItem, type BoardStage, type Measure } from "@/lib/opportunities/stages";
import { integer, money } from "@/lib/format";

export const ETAPAS: Record<BoardStage, { nome: string; vazio: string }> = {
  found: { nome: "Encontrada", vazio: "O que a coleta trouxer e ainda não tiver nota." },
  triaged: { nome: "Triada", vazio: "O que já tem nota e espera a sua decisão." },
  material_ready: { nome: "Pronta para enviar", vazio: "Quem já tem currículo ou proposta para mandar." },
  sent: { nome: "Enviada", vazio: "O que você enviou e espera resposta." },
  interview: { nome: "Entrevista", vazio: "Quem respondeu e quer conversar." },
  closed: { nome: "Fechada", vazio: "O processo terminou, com ou sem contratação." },
};

const POR: Record<Measure["period"], string> = { month: "", total: "", year: "\u00a0por\u00a0ano", hour: "\u00a0por\u00a0hora" };

/** "média R$ 2.400 · até R$ 4.800", "projeto: R$ 4.800", "R$ 9.600 em projetos", "R$ 35 a R$ 70 por hora". Uma vaga só mostra o valor dela. */
export function textoDaMedida({ kind, track, currency, period, amount, upTo }: Measure): string {
  const valor = money({ amount, currency });
  if (kind === "sum") return `${valor} em\u00a0projetos`;
  const maior = upTo === null ? null : money({ amount: upTo, currency });
  const projeto = track === "gig" && period === "total" ? "projeto: " : "";
  if (kind === "range") return `${maior ? `${valor} a ${maior}` : valor}${POR[period]}`;
  return maior ? `${projeto}média ${valor} · até ${maior}${POR[period]}` : `${projeto}${valor}${POR[period]}`;
}

/** O que dizer do dinheiro em uma etapa. Quando quase ninguém informa o salário, vale mais quantas passam do corte. */
export function resumoDosValores(itens: readonly BoardItem[], corte: number, gigs: boolean): string[] {
  const medidas = measures(itens, { gigs }).map(textoDaMedida);
  if (medidas.length > 0 || itens.length === 0) return medidas;
  const acima = itens.filter(({ score }) => score !== null && score >= corte).length;
  return [acima > 0 ? `${integer(acima)} acima do corte` : "sem valor informado"];
}

export const MOEDAS = [
  { valor: "BRL", rotulo: "Em reais", grupo: "moeda" },
  { valor: "USD", rotulo: "Em dólares", grupo: "moeda" },
  { valor: "EUR", rotulo: "Em euros", grupo: "moeda" },
] as const;
