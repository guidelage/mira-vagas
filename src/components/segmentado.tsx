"use client";

import type { ChangeEvent, ReactNode } from "react";

export interface Segmento<T extends string> {
  valor: T;
  rotulo: string;
  icone?: ReactNode;
}

/** A marca sai de onde estava e desliza até a escolhida. Pelo teclado, ou com menos movimento, só muda. */
function deslizar({ currentTarget: escolhido }: ChangeEvent<HTMLInputElement>) {
  if (escolhido.matches(":focus-visible") || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const para = escolhido.closest("label");
  const de = para?.parentElement?.querySelector<HTMLElement>("label[data-ligado]");
  if (!para || !de || de === para) return;
  const [antes, agora] = [de.getBoundingClientRect(), para.getBoundingClientRect()];
  para.querySelector("[data-marca]")?.animate(
    [{ transform: `translate(${antes.left - agora.left}px, ${antes.top - agora.top}px) scale(${antes.width / agora.width}, ${antes.height / agora.height})` }, { transform: "none" }],
    { duration: 180, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
  );
}

/**
 * Grupo de rádio nativo: setas do teclado e leitor de tela sem código extra. O desenho segue o
 * segmented-control-clean do affectUI (MIT, Florian Höller).
 */
export function Segmentado<T extends string>({
  nome,
  legenda,
  opcoes,
  valor,
  aoMudar,
  className = "",
}: {
  nome: string;
  legenda: string;
  opcoes: readonly Segmento<T>[];
  valor: T;
  aoMudar: (valor: T) => void;
  className?: string;
}) {
  return (
    <fieldset className={`isolate flex rounded-controle bg-rebaixo p-0.5 ${className}`}>
      <legend className="sr-only">{legenda}</legend>
      {opcoes.map((opcao) => (
        <label
          key={opcao.valor}
          data-ligado={opcao.valor === valor ? "" : undefined}
          title={opcao.icone ? opcao.rotulo : undefined}
          className="relative flex h-9 flex-1 items-center justify-center rounded-segmento px-3 whitespace-nowrap text-tinta-2 transition-[color,scale] duration-120 ease-out active:scale-98 hover:text-tinta has-checked:font-semibold has-checked:text-tinta has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-acao max-mesa:h-11 pointer-coarse:h-11"
        >
          <input
            type="radio"
            name={nome}
            value={opcao.valor}
            checked={opcao.valor === valor}
            onChange={(evento) => {
              deslizar(evento);
              aoMudar(opcao.valor);
            }}
            className="absolute inset-0 z-2 size-full cursor-pointer appearance-none opacity-0"
          />
          <span data-marca aria-hidden="true" className={`absolute inset-0 origin-top-left rounded-segmento bg-elevado shadow-contorno ${opcao.valor === valor ? "" : "hidden"}`} />
          {opcao.icone && <span className="relative z-1">{opcao.icone}</span>}
          <span data-texto={opcao.rotulo} className={opcao.icone ? "sr-only" : "guarda-negrito relative z-1 text-center"}>
            {opcao.rotulo}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
