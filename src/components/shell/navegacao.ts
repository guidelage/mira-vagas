import { ChartSpline, Inbox, Plug, Rss, SquareKanban, UserRound, type LucideIcon } from "lucide-react";

export interface Destino {
  rotulo: string;
  icone: LucideIcon;
  rota: string;
}

export const HOJE: Destino = { rotulo: "Hoje", icone: Inbox, rota: "/" };
const ESTEIRA: Destino = { rotulo: "Esteira", icone: SquareKanban, rota: "/esteira" };
const PERFIS: Destino = { rotulo: "Perfis", icone: UserRound, rota: "/perfis" };
const FONTES: Destino = { rotulo: "Fontes", icone: Rss, rota: "/fontes" };
const EVALS: Destino = { rotulo: "Evals e custos", icone: ChartSpline, rota: "/evals" };
const CONEXOES: Destino = { rotulo: "Conexões", icone: Plug, rota: "/conexoes" };

/** Na barra lateral, separados só pelo vão. */
export const GRUPOS: readonly (readonly Destino[])[] = [[HOJE, ESTEIRA], [PERFIS, FONTES], [EVALS, CONEXOES]];
/** No celular: quatro abas e o resto em "Mais". */
export const ABAS: readonly Destino[] = [HOJE, ESTEIRA, PERFIS, FONTES];
export const MAIS: readonly Destino[] = [EVALS, CONEXOES];
