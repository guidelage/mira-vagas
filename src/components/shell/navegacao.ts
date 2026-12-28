import { BriefcaseBusiness, ChartSpline, House, Plug, Rss, SquareKanban, UserRound, type LucideIcon } from "lucide-react";

export interface Destino {
  rotulo: string;
  icone: LucideIcon;
  rota: string;
}

/** O começo: para onde a marca leva, de qualquer tela. */
export const INICIO: Destino = { rotulo: "Hoje", icone: House, rota: "/" };
const VAGAS: Destino = { rotulo: "Vagas", icone: BriefcaseBusiness, rota: "/vagas" };
const FONTES: Destino = { rotulo: "Fontes", icone: Rss, rota: "/fontes" };
const ESTEIRA: Destino = { rotulo: "Esteira", icone: SquareKanban, rota: "/esteira" };
const PERFIS: Destino = { rotulo: "Perfis", icone: UserRound, rota: "/perfis" };
const EVALS: Destino = { rotulo: "Evals e custos", icone: ChartSpline, rota: "/evals" };
const CONEXOES: Destino = { rotulo: "Conexões", icone: Plug, rota: "/conexoes" };

/** Os três momentos de quem procura trabalho. No menu, o nome do grupo fica no primeiro nível e as telas, recuadas. */
export const GRUPOS: readonly { titulo: string; destinos: readonly Destino[] }[] = [
  { titulo: "Procurar", destinos: [VAGAS, FONTES] },
  { titulo: "Candidatar", destinos: [ESTEIRA, PERFIS] },
  { titulo: "Ajustar", destinos: [EVALS, CONEXOES] },
];
/** No celular: quatro abas e o resto em "Mais", nos mesmos grupos. */
export const ABAS: readonly Destino[] = [INICIO, VAGAS, ESTEIRA, PERFIS];
export const MAIS = GRUPOS.flatMap(({ titulo, destinos }) => {
  const resto = destinos.filter((destino) => !ABAS.includes(destino));
  return resto.length > 0 ? [{ titulo, destinos: resto }] : [];
});
