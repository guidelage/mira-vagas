"use client";

import { useState, type ReactNode } from "react";
import type { Total } from "@/lib/opportunities/stages";
import { Numero } from "../affect/numero";
import { botao } from "../botao";
import { textoDoTotal } from "./rotulos";

const DE_CADA_VEZ = 40;

/** Uma etapa: uma calha rebaixada com os cartões soltos dentro. Ao passar um cartão por cima, ela escurece. */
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
      className={`mesa:row-span-2 mesa:rounded-folha mesa:bg-calha mesa:p-1 mesa:grid mesa:min-h-0 mesa:snap-start mesa:grid-rows-subgrid transition-[background-color] duration-120 ${noCelular ? "" : "max-mesa:hidden"} ${porCima && recebe ? "bg-rebaixo!" : ""}`}
    >
      <div className="px-3 pt-2 pb-3 max-mesa:px-6 mesa:pt-3">
        <h2 id={`trilho-${etapa}`} className="flex items-baseline justify-between gap-2 font-semibold">
          {nome}
          <span className="text-nota">
            <Numero>{String(itens.length)}</Numero>
          </span>
        </h2>
        <ul className="mt-1 text-meta text-tinta-2">
          {totais.map((total) => (
            <li key={total.currency + total.period}>{textoDoTotal(total)}</li>
          ))}
        </ul>
      </div>
      {itens.length === 0 ? (
        <p className="px-3 pb-3 text-meta text-tinta-3 max-mesa:px-6">{filtrado ? "Nada com este filtro." : vazio}</p>
      ) : (
        <div className="relative [scrollbar-width:thin] mesa:min-h-0 mesa:overflow-y-auto mesa:overscroll-contain mesa:rounded-cartao">
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-2 p-px pb-3 max-mesa:px-4">{itens.slice(0, visiveis).map(children)}</ul>
          {resto > 0 && (
            <div className="px-2 pb-2">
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
