import { Check, CircleDashed, Minus } from "lucide-react";
import type { Evidence } from "@/lib/opportunities/types";

/** O que se pede e o fato que comprova. É a explicação da nota; nunca vira parágrafo. */
export function Prova({ itens, coluna }: { itens: readonly Evidence[]; coluna: string }) {
  return (
    <table className="mt-2 w-full border-collapse text-left">
      <thead className="sr-only">
        <tr>
          <th scope="col">Situação</th>
          <th scope="col">{coluna}</th>
          <th scope="col">Fato que comprova</th>
        </tr>
      </thead>
      <tbody>
        {itens.map(({ requirement, fact, unverified }) => (
          <tr key={requirement} className="border-b border-linha align-top last:border-0">
            <td className="w-8 py-2">
              {fact && unverified ? (
                <CircleDashed size={16} className="mt-0.75 text-alerta" role="img" aria-label="Falta conferir" />
              ) : fact ? (
                <Check size={16} className="mt-0.75 text-ok" role="img" aria-label="Comprovado" />
              ) : (
                <Minus size={16} className="mt-0.75 text-alerta" role="img" aria-label="Sem prova" />
              )}
            </td>
            <th scope="row" className="w-1/2 py-2 pr-4 font-medium wrap-anywhere">
              {requirement}
            </th>
            <td className="py-2 text-tinta-2 wrap-anywhere">
              {fact ?? "Nenhum fato comprova"}
              {fact && unverified && <span className="block text-meta text-tinta-3">Falta você conferir em Perfis</span>}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
