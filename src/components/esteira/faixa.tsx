/**
 * "média R$ 2.400 · até R$ 4.800". Quando não cabe em uma linha, cada parte ganha a sua, e o
 * ponto do começo da linha fica fora da área visível, em vez de sobrar no fim da anterior.
 */
export function FaixaDeValor({ texto }: { texto: string }) {
  return (
    <span className="block overflow-hidden">
      <span className="-ml-3 flex flex-wrap">
        {texto.split(" · ").map((parte) => (
          <span key={parte} className="flex min-w-0 before:w-3 before:shrink-0 before:text-center before:content-['·']">
            {parte}
          </span>
        ))}
      </span>
    </span>
  );
}
