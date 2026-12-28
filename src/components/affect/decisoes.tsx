/*
 * Adaptado de affectUI (MIT, Copyright (c) 2026 Florian Höller, adfects): decision-inbox-clean.
 * Reescrito com os tokens, os raios e o português do MiraVagas. Licença em THIRD_PARTY_NOTICES.md.
 */
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

export interface Decisao {
  id: string;
  Icone: LucideIcon;
  /** Âmbar: só quando a pessoa é quem está segurando a conversa. */
  urgente?: boolean;
  titulo: string;
  /** O motivo, em uma frase. */
  motivo: ReactNode;
  quando?: string;
  acao: ReactNode;
}

/** O que está parado esperando a pessoa: uma linha por decisão, com o motivo e o botão que resolve. */
export function CaixaDeDecisoes({ rotulo, decisoes }: { rotulo: string; decisoes: readonly Decisao[] }) {
  return (
    <ul aria-label={rotulo} className="grid grid-cols-[minmax(0,1fr)]">
      {decisoes.map(({ id, Icone, urgente, titulo, motivo, quando, acao }) => (
        <li key={id} className="grid grid-cols-[1.25rem_minmax(0,1fr)] items-start gap-x-3 gap-y-2 border-linha py-3 not-first:border-t first:pt-0 last:pb-0 @md:grid-cols-[1.25rem_minmax(0,1fr)_auto]">
          <Icone size={20} aria-hidden="true" className={`mt-0.5 ${urgente ? "text-alerta" : "text-tinta-3"}`} />
          <div className="min-w-0">
            <p className="flex items-baseline gap-3">
              <span className="line-clamp-1 min-w-0 font-semibold wrap-anywhere">{titulo}</span>
              {quando && <span className="flex-none text-meta text-tinta-3">{quando}</span>}
            </p>
            <p className="line-clamp-2 text-meta text-tinta-2 wrap-anywhere">{motivo}</p>
          </div>
          <div className="col-start-2 flex flex-wrap gap-2 @md:col-start-3">{acao}</div>
        </li>
      ))}
    </ul>
  );
}
