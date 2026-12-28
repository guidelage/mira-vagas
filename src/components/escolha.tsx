"use client";

import { ChevronDown } from "lucide-react";
import { useId } from "react";
import { ANY_DATE, type Period } from "@/lib/opportunities/period";

/** Escolha quieta: texto de 13px sem moldura. Só ganha cor a que saiu do padrão. */
export function Escolha({ rotulo, valor, padrao, opcoes, aoMudar }: { rotulo: string; valor: string; padrao: string; opcoes: Readonly<Record<string, string>>; aoMudar: (valor: string) => void }) {
  return (
    <span className="relative min-w-0">
      <select
        aria-label={rotulo}
        value={valor}
        onChange={(evento) => aoMudar(evento.target.value)}
        className={`seletor inline-flex h-8 max-w-full items-center truncate rounded-controle pr-7 pl-2 text-meta hover:bg-rebaixo max-mesa:h-11 pointer-coarse:h-11 ${valor === padrao ? "text-tinta-2" : "bg-acao-suave font-semibold text-acao"}`}
      >
        {Object.entries(opcoes).map(([codigo, texto]) => (
          <option key={codigo} value={codigo}>
            {texto}
          </option>
        ))}
      </select>
      <ChevronDown size={16} aria-hidden="true" className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-tinta-3" />
    </span>
  );
}

/** A ordem é a da tela. Chave só de números iria para o começo do objeto, daí o "d". */
const PERIODOS: Record<string, string> = {
  any: "Qualquer data",
  d1: "Hoje (24h)",
  d3: "Últimos 3 dias",
  d7: "Últimos 7 dias",
  d14: "Últimos 14 dias",
  d30: "Últimos 30 dias",
  range: "Escolher datas",
};
const comoOpcao = (kind: Period["kind"]) => (kind in PERIODOS ? kind : `d${kind}`);

/** Quando foi publicada. */
export function EscolherPeriodo({ periodo, aoMudar }: { periodo: Period; aoMudar: (periodo: Period) => void }) {
  return (
    <Escolha
      rotulo="Publicada"
      valor={comoOpcao(periodo.kind)}
      padrao="any"
      opcoes={PERIODOS}
      aoMudar={(opcao) => aoMudar({ ...ANY_DATE, kind: opcao.replace(/^d(?=\d)/, "") as Period["kind"] })}
    />
  );
}

/** As duas datas do intervalo. Uma só já vale: "até" sozinho pega tudo que veio antes. */
export function DatasDoPeriodo({ periodo, aoMudar, className = "" }: { periodo: Period; aoMudar: (periodo: Period) => void; className?: string }) {
  const id = useId();
  if (periodo.kind !== "range") return null;
  const campo = (nome: "from" | "to", texto: string) => (
    <div className="flex items-center gap-2">
      <label htmlFor={`${id}-${nome}`} className="min-w-6 text-meta text-tinta-2">
        {texto}
      </label>
      <input
        id={`${id}-${nome}`}
        type="date"
        value={periodo[nome]}
        min={nome === "to" ? periodo.from || undefined : undefined}
        max={nome === "from" ? periodo.to || undefined : undefined}
        onChange={(evento) => aoMudar({ ...periodo, [nome]: evento.target.value })}
        className="campo w-auto!"
      />
    </div>
  );
  return (
    <div role="group" aria-label="Publicada entre" className={`flex flex-wrap gap-x-4 gap-y-2 ${className}`}>
      {campo("from", "De")}
      {campo("to", "Até")}
    </div>
  );
}
