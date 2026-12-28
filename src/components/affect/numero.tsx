/*
 * Adaptado de affectUI (MIT, Copyright (c) 2026 Florian Höller, adfects): number-ticker.
 * Reescrito com os tokens, os raios e o português do MiraVagas. Licença em THIRD_PARTY_NOTICES.md.
 */

/**
 * Um número que rola até o valor, algarismo por algarismo. O texto já vem formatado ("R$ 1.290"),
 * então moeda e idioma são de quem chama. É só CSS: sai pronto do servidor, funciona sem script, e
 * com menos movimento já aparece no lugar. Contar da direita faz o milhar novo entrar sem trocar os outros.
 */
export function Numero({ children: texto, className = "" }: { children: string; className?: string }) {
  const letras = [...texto];
  return (
    <span className={`numero ${className}`}>
      <span className="sr-only">{texto}</span>
      <span aria-hidden="true" className="numero-trilho">
        {letras.map((letra, i) => {
          const casa = letras.length - i;
          return /\d/.test(letra) ? (
            <span key={casa} className="numero-coluna">
              <span className="numero-pilha" style={{ transform: `translateY(${-Number(letra) * 10}%)` }}>
                {"0123456789".split("").map((algarismo) => (
                  <span key={algarismo}>{algarismo}</span>
                ))}
              </span>
            </span>
          ) : (
            <span key={`t${casa}`}>{letra}</span>
          );
        })}
      </span>
    </span>
  );
}
