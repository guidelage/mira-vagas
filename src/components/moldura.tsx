import type { ReactNode } from "react";

/** Cabeçalho igual em toda tela (DESIGN.md, 6.1). O ponto do título é a mira. */
export function Moldura({
  contexto,
  titulo,
  resumo,
  resumoVivo = false,
  controles,
  className = "",
}: {
  contexto: ReactNode;
  titulo: string;
  resumo: ReactNode;
  /** O resumo muda enquanto a pessoa filtra ou espera: no celular guarda duas linhas, e o que vem abaixo não pula. */
  resumoVivo?: boolean;
  controles?: ReactNode;
  className?: string;
}) {
  return (
    <header
      className={`flex gap-4 px-4 pt-6 pb-4 max-mesa:flex-col mesa:items-end mesa:gap-6 mesa:px-10 mesa:pt-8 mesa:pb-6 ${className}`}
    >
      <div className="min-w-0 flex-1">
        <p className="text-tinta-2">{contexto}</p>
        <h1 className="mt-1 mb-2 text-folha mesa:text-tela">
          {titulo}
          <span className="text-acao">.</span>
        </h1>
        <p className={`text-tinta-2 ${resumoVivo ? "max-mesa:min-h-[2lh]" : ""}`}>{resumo}</p>
      </div>
      {controles && <div className="flex items-center gap-4">{controles}</div>}
    </header>
  );
}
