"use client";

/*
 * Adaptado de affectUI (MIT, Copyright (c) 2026 Florian Höller, adfects): notification-stack-clean.
 * Reescrito com os tokens, os raios e o português do MiraVagas. Licença em THIRD_PARTY_NOTICES.md.
 */

import { X } from "lucide-react";
import type { ReactNode } from "react";
import { botao } from "../botao";

export interface Aviso {
  id: string;
  texto: ReactNode;
  acao?: ReactNode;
  /** Quem não some sozinho precisa de um jeito de sair. */
  aoFechar?: () => void;
}

/** Os avisos no pé da tela, um sobre o outro, o mais novo embaixo. A região fica sempre montada: é ela que o leitor de tela ouve. */
export function PilhaDeAvisos({ avisos, className = "mesa:bottom-6" }: { avisos: readonly Aviso[]; className?: string }) {
  return (
    <div role="status" className={`pointer-events-none fixed inset-x-4 bottom-24 z-50 flex flex-col items-center gap-2 ${className}`}>
      {avisos.map(({ id, texto, acao, aoFechar }) => (
        <div key={id} className="aviso pointer-events-auto flex min-h-14 max-w-140 items-center gap-3 rounded-folha bg-elevado p-2 pl-4 shadow-alta">
          <p className="line-clamp-4 min-w-0 flex-1 py-2 wrap-anywhere">{texto}</p>
          {acao}
          {aoFechar && (
            <button type="button" aria-label="Fechar" title="Fechar" onClick={aoFechar} className={botao("fantasma")}>
              <X size={16} />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
