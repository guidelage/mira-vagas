"use client";

import { ArrowRight, Clock, Ellipsis } from "lucide-react";
import type { DragEvent } from "react";

export const idDoCartao = (id: string) => `cartao-${id}`;

/** Não é etapa: divide o menu com elas. */
const ARQUIVAR = "arquivar";
const CONTROLE =
  "relative flex size-8 items-center justify-center rounded-segmento text-tinta-2 hover:bg-rebaixo hover:text-tinta max-mesa:size-11 pointer-coarse:size-11";

/** Um cartão do trilho. Arrasta com o mouse; com teclado ou toque, os dois controles fazem o mesmo. */
export function Cartao<E extends string>({
  id,
  titulo,
  detalhe,
  valor,
  nota,
  tempo,
  parada,
  etapa,
  etapas,
  seguinte,
  arrastado,
  naoMovido,
  aoAbrir,
  aoMover,
  aoArquivar,
  aoArrastar,
}: {
  id: string;
  titulo: string;
  detalhe: string;
  valor: string | null;
  nota: number | null;
  /** Há quanto tempo está nesta etapa, e se isso é demais. */
  tempo: string;
  parada: boolean;
  etapa: E;
  /** Todas, na ordem, com o nome da tela. */
  etapas: readonly { valor: E; nome: string }[];
  seguinte: E | null;
  arrastado: boolean;
  naoMovido: boolean;
  aoAbrir: () => void;
  aoMover: (etapa: E) => void;
  aoArquivar: () => void;
  /** `false` quando solta, dentro ou fora de um trilho. */
  aoArrastar: (arrastando: boolean) => void;
}) {
  const nomeDaSeguinte = etapas.find(({ valor }) => valor === seguinte)?.nome;

  function pegar(evento: DragEvent) {
    evento.dataTransfer.effectAllowed = "move";
    evento.dataTransfer.setData("text/plain", titulo);
    // Depois da foto que o navegador tira do cartão, para ela não sair apagada.
    setTimeout(() => aoArrastar(true));
  }

  return (
    <li
      draggable
      onDragStart={pegar}
      onDragEnd={() => aoArrastar(false)}
      onClick={(evento) => {
        if ((evento.target as Element).closest("[data-controles]")) return;
        // Clique fora do título também: é para o título que o foco volta quando a gaveta fecha.
        evento.currentTarget.querySelector("button")?.focus({ preventScroll: true });
        aoAbrir();
      }}
      className={`group relative cursor-pointer rounded-cartao bg-elevado px-3 pt-3 pb-1 shadow-contorno transition-[opacity,box-shadow] duration-180 hover:shadow-contorno-forte ${arrastado ? "opacity-40" : ""}`}
    >
      <button type="button" id={idDoCartao(id)} className="line-clamp-3 text-left font-semibold wrap-anywhere">
        {titulo}
      </button>
      <p title={detalhe} className="truncate text-meta text-tinta-2">
        {detalhe}
      </p>
      <p className="mt-1 flex flex-wrap justify-between gap-x-2 text-meta">
        <span>{valor ?? <span className="text-tinta-3">sem valor</span>}</span>
        <span className="text-tinta-2">{nota === null ? "sem nota" : `nota ${nota}`}</span>
      </p>
      <div data-controles className="flex min-h-8 cursor-default items-center">
        <span className={`flex min-w-0 flex-1 gap-1 text-meta leading-tight ${parada ? "text-alerta" : "text-tinta-3"}`}>
          {parada && <Clock size={16} />}
          <span>
            {parada && <span className="mesa:sr-only">parada </span>}
            {tempo}
          </span>
        </span>
        <span className="-mr-2 flex flex-none transition-opacity duration-120 mesa:pointer-fine:opacity-0 mesa:pointer-fine:group-focus-within:opacity-100 mesa:pointer-fine:group-hover:opacity-100">
          <span
            title="Mudar de etapa ou arquivar"
            className={`${CONTROLE} has-focus-visible:outline-2 has-focus-visible:outline-acao`}
          >
            <Ellipsis size={16} />
            <select
              value={etapa}
              aria-label={`Etapa de ${titulo}, ou arquivar`}
              onChange={(evento) => (evento.target.value === ARQUIVAR ? aoArquivar() : aoMover(evento.target.value as E))}
              className="seletor absolute inset-0 size-full min-w-0 cursor-pointer overflow-hidden opacity-0"
            >
              {etapas.map(({ valor, nome }) => (
                <option key={valor} value={valor}>
                  {nome}
                </option>
              ))}
              <hr />
              <option value={ARQUIVAR}>Arquivar</option>
            </select>
          </span>
          {seguinte && (
            <button
              type="button"
              title={`Mover para ${nomeDaSeguinte}`}
              aria-label={`Mover ${titulo} para ${nomeDaSeguinte}`}
              onClick={() => aoMover(seguinte)}
              className={CONTROLE}
            >
              <ArrowRight size={16} />
            </button>
          )}
        </span>
      </div>
      {naoMovido && (
        <p role="alert" className="pb-2 text-meta text-erro">
          Não foi movida. Tente de novo.
        </p>
      )}
    </li>
  );
}
