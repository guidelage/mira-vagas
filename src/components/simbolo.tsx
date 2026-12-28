/** Cinco traços pendurados na mesma linha, como na régua, formam o M. O do meio é o índice. */
export function Simbolo({ tamanho = 24 }: { tamanho?: number }) {
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 16 16" aria-hidden="true" className="flex-none">
      <path fill="currentColor" d="M1 2h2v12H1zM4 2h2v7H4zM10 2h2v7h-2zM13 2h2v12h-2z" />
      <path className="fill-acao" d="M7 2h2v10H7z" />
    </svg>
  );
}
