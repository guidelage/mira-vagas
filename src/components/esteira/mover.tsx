"use client";

import { startTransition, useEffect, useOptimistic, useRef, useState, type Ref } from "react";
import { botao } from "../botao";
import { idDoCartao } from "./cartao";

interface Movel<E extends string> {
  id: string;
  stage: E;
  since: string;
}

/** A última mudança, para poder desfazer. */
export interface Movida<T, E extends string> {
  item: T;
  para: E;
  desfeita: boolean;
}

/** Mudar de etapa: na hora, com volta se o banco recusar, e com desfazer. */
export function useMover<T extends Movel<E>, E extends string>(salvos: T[], gravar: (id: string, etapa: E, desde: string | null) => Promise<void>) {
  const [itens, mover] = useOptimistic(salvos, (atuais, { id, etapa, desde }: { id: string; etapa: E; desde: string }) =>
    atuais.map((item) => (item.id === id ? { ...item, stage: etapa, since: desde } : item)),
  );
  const [movida, setMovida] = useState<Movida<T, E> | null>(null);
  const [naoMovida, setNaoMovida] = useState<string | null>(null);
  const botaoDesfazer = useRef<HTMLButtonElement>(null);

  function levar(item: T, etapa: E, desde: string | null = null) {
    if (etapa === item.stage) return;
    setNaoMovida(null);
    setMovida({ item, para: etapa, desfeita: desde !== null });
    startTransition(async () => {
      mover({ id: item.id, etapa, desde: desde ?? new Date().toISOString() });
      try {
        await gravar(item.id, etapa, desde);
      } catch {
        setMovida(null);
        setNaoMovida(item.id);
      }
    });
  }

  const desfazer = ({ item, para }: Movida<T, E>) => levar({ ...item, stage: para }, item.stage, item.since);

  // O cartão some de um trilho e nasce em outro, então o foco vai atrás dele. No celular o
  // outro trilho está escondido e o foco fica no Desfazer.
  useEffect(() => {
    if (!movida) return;
    const cartao = document.getElementById(idDoCartao(movida.item.id));
    if (cartao?.checkVisibility()) cartao.focus({ preventScroll: true });
    else botaoDesfazer.current?.focus({ preventScroll: true });
  }, [movida]);

  useEffect(() => {
    if (!movida) return;
    const prazo = setTimeout(() => setMovida(null), 12_000);
    return () => clearTimeout(prazo);
  }, [movida]);

  return { itens, levar, naoMovida, movida, aoDesfazer: () => movida && desfazer(movida), botaoDesfazer };
}

/** O recado no pé da tela. Fica sempre montado: é uma região viva. */
export function Desfazer({
  texto,
  desfeita,
  aoDesfazer,
  ref,
}: {
  texto: string | null;
  desfeita: boolean;
  aoDesfazer: () => void;
  ref: Ref<HTMLButtonElement>;
}) {
  return (
    <div role="status" className="pointer-events-none fixed inset-x-4 bottom-24 z-50 flex justify-center mesa:bottom-6">
      {texto && (
        <p className={`pointer-events-auto flex min-h-12 max-w-140 items-center gap-2 rounded-folha border border-linha bg-elevado py-1 pl-4 shadow-alta ${desfeita ? "pr-4" : "pr-1"}`}>
          <span className="line-clamp-4 min-w-0 flex-1 py-1 wrap-anywhere">{texto}</span>
          {!desfeita && (
            <button ref={ref} type="button" onClick={aoDesfazer} className={botao("fantasma", "text-acao!")}>
              Desfazer
            </button>
          )}
        </p>
      )}
    </div>
  );
}

/** No celular aparece um trilho por vez, e esta grade escolhe qual. */
export function EscolherEtapa<E extends string>({ etapas, atual, contar, nomes, aoMudar }: { etapas: readonly E[]; atual: E; contar: (etapa: E) => number; nomes: Readonly<Record<E, { nome: string }>>; aoMudar: (etapa: E) => void }) {
  return (
    <fieldset className="grid grid-cols-3 border-t border-linha mesa:hidden">
      <legend className="sr-only">Etapa</legend>
      {etapas.map((etapa) => (
        <label
          key={etapa}
          className="relative flex min-h-14 flex-col justify-center border-linha pr-1 pl-4 text-meta text-tinta-2 not-nth-[3n]:border-r nth-[n+4]:border-t has-checked:bg-acao-suave has-checked:font-semibold has-checked:text-tinta has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-acao"
        >
          <input
            type="radio"
            name="etapa"
            checked={etapa === atual}
            onChange={() => aoMudar(etapa)}
            className="absolute inset-0 size-full cursor-pointer appearance-none opacity-0"
          />
          <span className="text-secao text-tinta">{contar(etapa)}</span>
          <span data-texto={nomes[etapa].nome} className="guarda-negrito">
            {nomes[etapa].nome}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
