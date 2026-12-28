"use client";

/*
 * Adaptado de affectUI (MIT, Copyright (c) 2026 Florian Höller, adfects): filter-menu-clean.
 * Reescrito com os tokens, os raios e o português do MiraVagas. Licença em THIRD_PARTY_NOTICES.md.
 */

import { Check, ListFilter, X } from "lucide-react";
import { useId } from "react";
import { botao } from "../botao";

export interface Filtro<T extends string> {
  valor: T;
  rotulo: string;
  total: number;
  /** Marcados do mesmo grupo se somam; de grupos diferentes, se cruzam. No menu, uma linha os separa. */
  grupo?: string;
}

/** Passa quem casa com ao menos um dos ligados de cada grupo. */
export function filtrar<I, T extends string>(itens: readonly I[], filtros: readonly { valor: T; grupo?: string }[], ligados: readonly T[], casa: Readonly<Record<T, (item: I) => boolean>>): I[] {
  const grupos = Map.groupBy(filtros.filter(({ valor }) => ligados.includes(valor)), ({ valor, grupo }) => grupo ?? valor);
  return itens.filter((item) => [...grupos.values()].every((doGrupo) => doGrupo.some(({ valor }) => casa[valor](item))));
}

/** Um botão que abre as marcações, e cada uma ligada vira uma etiqueta que sai com um clique. O menu é um popover nativo. */
export function MenuDeFiltros<T extends string>({ filtros, ligados, aoMudar, compacto = false, className = "" }: { filtros: readonly Filtro<T>[]; ligados: readonly T[]; aoMudar: (ligados: T[]) => void; /** Só o ícone, ao lado de um campo que já diz o assunto. */ compacto?: boolean; className?: string }) {
  const id = useId().replace(/[^\w-]/g, "");
  const alternar = (valor: T) => aoMudar(ligados.includes(valor) ? ligados.filter((um) => um !== valor) : [...ligados, valor]);
  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      <button type="button" popoverTarget={id} style={{ anchorName: `--${id}` }} className={botao("linha", compacto ? "w-10 px-0! max-mesa:w-11 pointer-coarse:w-11" : "")}>
        <ListFilter size={16} aria-hidden="true" />
        <span className={compacto ? "sr-only" : ""}>Filtrar</span>
      </button>
      <div id={id} popover="auto" style={{ positionAnchor: `--${id}` }} className="menu-flutuante menu-ancorado m-0 w-64 rounded-cartao bg-elevado p-1 text-tinta shadow-alta">
        <fieldset>
          <legend className="sr-only">Mostrar só</legend>
          {filtros.map(({ valor, rotulo, total, grupo }, i) => (
            <label key={valor} data-separa={(i > 0 && grupo !== filtros[i - 1]?.grupo) || undefined} className="data-separa:mt-2 data-separa:before:absolute data-separa:before:inset-x-2 data-separa:before:-top-1 data-separa:before:border-t data-separa:before:border-linha group relative flex min-h-10 items-center gap-3 rounded-segmento px-2 hover:bg-rebaixo has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-acao max-mesa:min-h-11 pointer-coarse:min-h-11">
              <input type="checkbox" checked={ligados.includes(valor)} onChange={() => alternar(valor)} className="absolute inset-0 size-full cursor-pointer appearance-none opacity-0" />
              <span aria-hidden="true" className="flex size-5 flex-none items-center justify-center rounded-marca border border-linha-campo text-acao-texto group-has-checked:border-acao group-has-checked:bg-acao">
                <Check size={16} className="invisible group-has-checked:visible" />
              </span>
              <span className="flex-1">{rotulo}</span>
              <span className="text-meta text-tinta-3">{total}</span>
            </label>
          ))}
        </fieldset>
      </div>
      {filtros
        .filter(({ valor }) => ligados.includes(valor))
        .map(({ valor, rotulo }) => (
          <button key={valor} type="button" onClick={() => alternar(valor)} aria-label={`Tirar o filtro ${rotulo}`} className="inline-flex h-8 items-center gap-1 rounded-pilula bg-acao-suave pr-2 pl-3 text-meta font-semibold hover:bg-rebaixo max-mesa:h-11 pointer-coarse:h-11">
            {rotulo}
            <X size={16} aria-hidden="true" className="text-tinta-2" />
          </button>
        ))}
    </div>
  );
}
