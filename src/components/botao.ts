const BASE =
  "inline-flex h-10 items-center justify-center gap-2 rounded-controle font-semibold whitespace-nowrap " +
  "transition-[background-color,border-color,color,scale] duration-120 ease-out active:scale-97 max-mesa:h-11 pointer-coarse:h-11 aria-busy:cursor-progress disabled:opacity-60";

const VARIANTES = {
  /** Um por tela: a decisão. */
  acao: "bg-acao px-4 text-acao-texto hover:bg-acao-forte",
  linha: "border border-linha-forte bg-superficie px-4 hover:border-tinta-3",
  perigo: "border border-linha-forte bg-superficie px-4 text-erro hover:border-erro",
  fantasma: "px-3 text-tinta-2 hover:bg-rebaixo hover:text-tinta",
};

/** Classes, e não componente, porque a mesma aparência serve a `button` e a `a`. */
export const botao = (variante: keyof typeof VARIANTES, extra = "") => `${BASE} ${VARIANTES[variante]} ${extra}`;
