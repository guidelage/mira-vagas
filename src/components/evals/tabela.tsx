import type { ReactNode } from "react";

/** Tabela de 13px com número à direita (DESIGN.md, 4.6). A primeira coluna é sempre texto. */
export function Tabela({ legenda, colunas, children }: { legenda: string; colunas: readonly Coluna[]; children: ReactNode }) {
  return (
    <table className="w-full border-collapse text-left text-meta">
      <caption className="sr-only">{legenda}</caption>
      <thead>
        <tr className="border-b border-linha text-tinta-3">
          {colunas.map(({ titulo, classe = "", texto }, i) => (
            <th key={titulo} scope="col" className={`h-10 pr-4 font-normal last:pr-0 ${i > 0 && !texto ? "text-right" : ""} ${classe}`}>
              {titulo}
            </th>
          ))}
        </tr>
      </thead>
      {children}
    </table>
  );
}

export interface Coluna {
  titulo: string;
  classe?: string;
  /** Coluna de texto fica à esquerda. */
  texto?: boolean;
}

export const LINHA = "border-b border-linha last:border-0";
export const NOME = "py-2.5 pr-4 text-left font-semibold wrap-anywhere";
export const TEXTO = "py-2.5 pr-4";
export const NUMERO = "py-2.5 pr-4 text-right whitespace-nowrap last:pr-0";
