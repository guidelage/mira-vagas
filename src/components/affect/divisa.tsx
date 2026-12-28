"use client";

/*
 * Adaptado de affectUI (MIT, Copyright (c) 2026 Florian Höller, adfects): resizable-clean.
 * Reescrito com os tokens, os raios e o português do MiraVagas. Licença em THIRD_PARTY_NOTICES.md.
 */

import { useRef, type KeyboardEvent, type PointerEvent } from "react";
import { COOKIES, DIVISOES, saveSplit, type Split } from "@/lib/preferences";

/**
 * A divisa entre a lista e a folha. Arrasta com o mouse, anda com as setas, e dois cliques voltam
 * ao tamanho de saída. A largura mora em uma variável no <html>, que o servidor já escreve a partir
 * do cookie: a tela abre no lugar certo, sem pular.
 */
export function Divisa({ nome, rotulo = "Largura da lista", className = "" }: { nome: Split; /** O que a pessoa está medindo. */ rotulo?: string; className?: string }) {
  const { inicial, menor, maior } = DIVISOES[nome];
  const barra = useRef<HTMLDivElement>(null);
  const variavel = `--divisa-${nome}`;
  const atual = () => Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue(variavel)) || inicial;

  function mostrar(valor: number) {
    const parte = Math.round(Math.min(maior, Math.max(menor, valor)) * 10) / 10;
    document.documentElement.style.setProperty(variavel, `${parte}%`);
    barra.current?.setAttribute("aria-valuenow", String(Math.round(parte)));
    return parte;
  }
  const guardar = (valor: number) => saveSplit(COOKIES.split, nome, mostrar(valor));

  function pegar(evento: PointerEvent<HTMLDivElement>) {
    if (evento.button !== 0) return;
    evento.preventDefault();
    evento.currentTarget.setPointerCapture(evento.pointerId);
    evento.currentTarget.dataset.pega = "";
  }
  function arrastar({ currentTarget, clientX }: PointerEvent<HTMLDivElement>) {
    const caixa = currentTarget.parentElement?.getBoundingClientRect();
    if (currentTarget.dataset.pega === undefined || !caixa) return;
    mostrar(((clientX - caixa.left) / caixa.width) * 100);
  }
  function soltar({ currentTarget }: PointerEvent<HTMLDivElement>) {
    if (currentTarget.dataset.pega === undefined) return;
    delete currentTarget.dataset.pega;
    guardar(atual());
  }
  function teclar(evento: KeyboardEvent) {
    const destino = { ArrowLeft: atual() - 2, ArrowRight: atual() + 2, Home: menor, End: maior, Enter: inicial }[evento.key];
    if (destino === undefined) return;
    evento.preventDefault();
    guardar(destino);
  }

  return (
    <div
      ref={barra}
      role="separator"
      aria-orientation="vertical"
      aria-label={rotulo}
      aria-valuemin={menor}
      aria-valuemax={maior}
      aria-valuenow={inicial}
      tabIndex={0}
      title="Arraste para mudar a largura. Dois cliques voltam ao normal."
      onPointerDown={pegar}
      onPointerMove={arrastar}
      onPointerUp={soltar}
      onPointerCancel={soltar}
      onDoubleClick={() => guardar(inicial)}
      onKeyDown={teclar}
      className={`divisa ${className}`}
      style={{ left: `var(${variavel}, ${inicial}%)` }}
    />
  );
}
