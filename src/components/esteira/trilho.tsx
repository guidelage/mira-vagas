"use client";

import { useState, type ReactNode } from "react";
import type { Total } from "@/lib/opportunities/stages";
import { botao } from "../botao";
import { textoDoTotal } from "./rotulos";

const DE_CADA_VEZ = 40;

/** Uma etapa. Sem caixa: só a linha que separa da próxima e, ao passar um cartão por cima, o fundo. */
export function Trilho<T>({
  etapa,
  nome,
  vazio,
  itens,
  totais,
  filtrado,
  noCelular,
  recebe,
  aoSoltar,
  children,
}: {
  etapa: string;
  nome: string;
  /** O que aparece enquanto não há nada. */
  vazio: string;
  itens: readonly T[];
  /** Uma linha por moeda. */
  totais: readonly Total[];
  filtrado: boolean;
  /** No celular aparece um trilho por vez. */
  noCelular: boolean;
  /** Há um cartão de outro trilho sendo arrastado. */
  recebe: boolean;
  aoSoltar: () => void;
  children: (item: T) => ReactNode;
}) {
  const [visiveis, setVisiveis] = useState(DE_CADA_VEZ);
  const [porCima, setPorCima] = useState(false);
  const resto = itens.length - visiveis;

  return (
    <section
      aria-labelledby={`trilho-${etapa}`}
      onDragOver={(evento) => {
        if (!recebe) return;
        evento.preventDefault();
        setPorCima(true);
      }}
      onDragLeave={(evento) => {
        if (!evento.currentTarget.contains(evento.relatedTarget as Node | null)) setPorCima(false);
      }}
      onDrop={(evento) => {
        evento.preventDefault();
        setPorCima(false);
        if (recebe) aoSoltar();
      }}
      className={`border-linha mesa:row-span-2 mesa:grid mesa:min-h-0 mesa:grid-rows-subgrid mesa:not-last:border-r ${noCelular ? "" : "max-mesa:hidden"} ${porCima && recebe ? "bg-acao-suave" : ""}`}
    >
      <div className="px-4 pt-6 pb-3">
        <h2 id={`trilho-${etapa}`} className="flex justify-between gap-2 font-semibold">
          {nome}
          <span className="font-normal text-tinta-2">{itens.length}</span>
        </h2>
        <ul className="mt-1 text-meta text-tinta-2">
          {totais.map((total) => (
            <li key={total.currency + total.period}>{textoDoTotal(total)}</li>
          ))}
        </ul>
      </div>
      {itens.length === 0 ? (
        <p className="border-t border-linha px-4 py-3 text-meta text-tinta-3">{filtrado ? "Nada com este filtro." : vazio}</p>
      ) : (
        <div className="relative [scrollbar-width:thin] mesa:min-h-0 mesa:overflow-y-auto mesa:overscroll-contain">
          <ul>{itens.slice(0, visiveis).map(children)}</ul>
          {resto > 0 && (
            <div className="border-t border-linha px-2 py-2">
              <button type="button" onClick={() => setVisiveis(visiveis + DE_CADA_VEZ)} className={botao("fantasma")}>
                Ver mais {Math.min(resto, DE_CADA_VEZ)} de {resto}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
