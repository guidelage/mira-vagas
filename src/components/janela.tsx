"use client";

import { createContext, use, useCallback, useImperativeHandle, useLayoutEffect, useRef, type ReactNode, type Ref } from "react";

const Fechar = createContext<(() => void) | null>(null);
/** Dentro de uma janela, fecha com a saída animada. Fora dela, faz o que recebeu. */
export const useFecharJanela = (reserva: () => void): (() => void) => use(Fechar) ?? reserva;

export interface AlcaDaJanela {
  fechar: () => void;
}

/**
 * Um `dialog` nativo: Esc, foco preso e devolvido vêm prontos. Sai pelo mesmo caminho por onde
 * entrou (globals.css), e só avisa quem abriu quando já saiu.
 */
export function Janela({
  titulo,
  aoFechar,
  podeFechar,
  className,
  ref,
  children,
}: {
  /** id do título, para o leitor de tela. */
  titulo: string;
  /** Já saiu da tela: hora de tirar do React. */
  aoFechar: () => void;
  /** Devolve falso para segurar o Esc e o clique fora, com mudança por salvar. */
  podeFechar?: () => boolean;
  className: string;
  ref?: Ref<AlcaDaJanela>;
  children: ReactNode;
}) {
  const caixa = useRef<HTMLDialogElement>(null);
  // De layout porque precisa fechar antes de sair da página: é o que devolve o foco.
  useLayoutEffect(() => {
    const dialogo = caixa.current;
    dialogo?.showModal();
    dialogo?.focus(); // na janela, e não no Fechar: o leitor de tela começa pelo título
    return () => dialogo?.close();
  }, []);
  const fechar = useCallback(() => caixa.current?.close(), []);
  useImperativeHandle(ref, () => ({ fechar }), [fechar]);
  const pedir = () => (podeFechar?.() ?? true) && fechar();
  return (
    <dialog
      ref={caixa}
      tabIndex={-1}
      aria-labelledby={titulo}
      onCancel={(evento) => {
        // Fechar o seletor de arquivo também chega aqui, borbulhando do campo.
        if (evento.target !== evento.currentTarget) return;
        evento.preventDefault();
        pedir();
      }}
      onClose={({ currentTarget: dialogo }) => {
        // O aviso chega atrasado: se ela já reabriu, não vale mais.
        if (dialogo.open) return;
        void Promise.allSettled(dialogo.getAnimations().map(({ finished }) => finished)).then(() => !dialogo.open && aoFechar());
      }}
      onClick={(evento) => evento.target === evento.currentTarget && pedir()}
      className={className}
    >
      <Fechar value={fechar}>{children}</Fechar>
    </dialog>
  );
}
