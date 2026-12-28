/*
 * Adaptado de affectUI (MIT, Copyright (c) 2026 Florian Höller, adfects): shimmer-loader.
 * Reescrito com os tokens, os raios e o português do MiraVagas. Licença em THIRD_PARTY_NOTICES.md.
 */

/** Um bloco no lugar do que ainda vai chegar. O brilho é um degradê fixo na janela, então todos varrem juntos. */
export const Esqueleto = ({ className = "" }: { className?: string }) => <span aria-hidden="true" className={`esqueleto ${className}`} />;

/** As linhas da lista enquanto a busca não volta, no mesmo desenho da linha de verdade. */
export function LinhasEsperando({ total = 5 }: { total?: number }) {
  return (
    <div aria-hidden="true" className="grid">
      {Array.from({ length: total }, (_, i) => (
        <div key={i} className="grid grid-cols-[2.5rem_minmax(0,1fr)_4rem] items-start gap-x-4 px-2 py-3">
          <Esqueleto className="mt-1 h-5 w-8 justify-self-end" />
          <span className="grid gap-2">
            <Esqueleto className={`h-4 ${["w-3/5", "w-4/5", "w-1/2"][i % 3]}`} />
            <Esqueleto className="h-3 w-2/5" />
          </span>
          <Esqueleto className="h-3" />
        </div>
      ))}
    </div>
  );
}
