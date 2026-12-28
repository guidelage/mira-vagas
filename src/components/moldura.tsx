import type { ReactNode } from "react";
import { Revelar } from "./affect/revelar";

/** Cabeçalho igual em toda tela (DESIGN.md, 6.1). O ponto do título é a mira. */
export function Moldura({
  contexto,
  titulo,
  resumo,
  controles,
  resumoVivo = false,
  className = "",
}: {
  contexto: ReactNode;
  titulo: string;
  resumo: ReactNode;
  controles?: ReactNode;
  /** O resumo muda enquanto a pessoa filtra ou espera: no celular guarda duas linhas, e o que vem abaixo não pula. */
  resumoVivo?: boolean;
  className?: string;
}) {
  return (
    <header className={`relative flex flex-none gap-4 px-4 pt-4 pb-4 max-mesa:flex-col mesa:flex-wrap mesa:items-end mesa:gap-x-6 mesa:px-8 mesa:pt-6 ${className}`}>
      <div className="min-w-0 mesa:flex-1 mesa:basis-72">
        <p className="text-meta text-tinta-2 first-letter:uppercase wrap-anywhere max-mesa:line-clamp-3">{contexto}</p>
        <h1 className="mt-1 text-folha mesa:text-tela">
          <Revelar>{titulo}</Revelar>
          <span className="text-acao">.</span>
        </h1>
        <p className={`mt-1 text-tinta-2 ${resumoVivo ? "max-mesa:min-h-[2lh]" : ""}`}>{resumo}</p>
      </div>
      {controles && <div className="flex items-center gap-2 max-mesa:flex-wrap mesa:ml-auto mesa:justify-end">{controles}</div>}
    </header>
  );
}
