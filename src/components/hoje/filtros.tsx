"use client";

import { ChevronDown, Search } from "lucide-react";
import type { Today, TodayOpportunity } from "@/lib/opportunities/types";
import { botao } from "../botao";

export interface Filtro {
  /** "mine" respeita o local e a modalidade do perfil. */
  regiao: "mine" | "remote" | "all";
  /** Nome da fonte, ou vazio para todas. */
  fonte: string;
  nota: "all" | "scored" | "unscored";
  busca: string;
}

export const SEM_FILTRO: Filtro = { regiao: "mine", fonte: "", nota: "all", busca: "" };
export const filtrando = (filtro: Filtro) => JSON.stringify(filtro) !== JSON.stringify(SEM_FILTRO);

const simples = (texto: string) => texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Cada palavra digitada precisa aparecer no título ou na empresa. */
export function casaBusca(busca: string, ...textos: (string | null)[]): boolean {
  const onde = simples(textos.join(" "));
  return simples(busca).split(/\s+/).every((palavra) => onde.includes(palavra));
}

export const naRegiao = (regiao: Filtro["regiao"], { reach }: TodayOpportunity) =>
  regiao === "all" || (regiao === "remote" ? reach === "remote" : reach !== "away");

export const passa = (filtro: Filtro, item: TodayOpportunity) =>
  (filtro.fonte === "" || item.source === filtro.fonte) &&
  (filtro.nota === "all" || (item.score !== null) === (filtro.nota === "scored")) &&
  casaBusca(filtro.busca, item.title, item.company);

function Escolha({ rotulo, valor, padrao, opcoes, aoMudar }: { rotulo: string; valor: string; padrao: string; opcoes: Readonly<Record<string, string>>; aoMudar: (valor: string) => void }) {
  return (
    <span className="relative min-w-0">
      <select
        aria-label={rotulo}
        value={valor}
        onChange={(evento) => aoMudar(evento.target.value)}
        className={`seletor inline-flex h-8 max-w-full items-center truncate rounded-controle pr-7 pl-2 text-meta hover:bg-rebaixo max-mesa:h-11 ${valor === padrao ? "text-tinta-2" : "bg-acao-suave font-semibold text-acao"}`}
      >
        {Object.entries(opcoes).map(([codigo, texto]) => (
          <option key={codigo} value={codigo}>
            {texto}
          </option>
        ))}
      </select>
      <ChevronDown size={16} aria-hidden="true" className="pointer-events-none absolute top-1/2 right-1.5 -translate-y-1/2 text-tinta-3" />
    </span>
  );
}

/** Uma busca e três escolhas quietas. Só ganha cor a que saiu do padrão. */
export function Filtros({ hoje, filtro, aoMudar }: { hoje: Today; filtro: Filtro; aoMudar: (mudanca: Partial<Filtro>) => void }) {
  const fontes = [...new Set(hoje.opportunities.map(({ source }) => source))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const temFora = hoje.opportunities.some(({ reach }) => reach === "away");
  const minha = hoje.place.known ? `Minha região${hoje.acceptsRemote ? " + remoto" : ""}` : "O que o perfil aceita";
  const regioes: Record<string, string> =
    hoje.place.known || temFora
      ? { mine: minha, remote: "Só remoto", all: "Todas as regiões" }
      : { mine: "Todas as regiões", remote: "Só remoto" };
  return (
    <search className="block border-b border-linha px-4 py-2" aria-label="Filtrar a lista">
      <div className="flex h-10 items-center gap-2 max-mesa:h-11">
        <label className="flex h-full min-w-0 flex-1 items-center gap-2 text-tinta-3 focus-within:text-tinta-2">
          <Search size={16} aria-hidden="true" className="flex-none" />
          <span className="sr-only">Buscar por título ou empresa</span>
          <input
            type="search"
            value={filtro.busca}
            onChange={(evento) => aoMudar({ busca: evento.target.value })}
            placeholder="Buscar título ou empresa"
            autoComplete="off"
            enterKeyHint="search"
            className="h-full min-w-0 flex-1 rounded-controle bg-transparent text-tinta placeholder:text-tinta-3 max-mesa:text-[1rem]"
          />
        </label>
        {filtrando(filtro) && (
          <button type="button" onClick={() => aoMudar(SEM_FILTRO)} className={botao("fantasma", "h-8! text-meta max-mesa:h-11!")}>
            Limpar
          </button>
        )}
      </div>
      <div className="-mx-2 flex flex-wrap items-center gap-x-1">
        <Escolha rotulo="Região" valor={filtro.regiao} padrao="mine" opcoes={regioes} aoMudar={(valor) => aoMudar({ regiao: valor as Filtro["regiao"] })} />
        {fontes.length > 1 && (
          <Escolha
            rotulo="Fonte"
            valor={filtro.fonte}
            padrao=""
            opcoes={{ "": "Todas as fontes", ...Object.fromEntries(fontes.map((fonte) => [fonte, fonte])) }}
            aoMudar={(fonte) => aoMudar({ fonte })}
          />
        )}
        <Escolha
          rotulo="Nota"
          valor={filtro.nota}
          padrao="all"
          opcoes={{ all: "Com e sem nota", scored: "Com nota", unscored: "Sem nota" }}
          aoMudar={(valor) => aoMudar({ nota: valor as Filtro["nota"] })}
        />
      </div>
    </search>
  );
}
