"use client";

import { useId, useOptimistic, useState, useTransition, type ReactNode } from "react";

/** Liga e desliga na hora. Se o banco recusar, volta sozinho e avisa. */
export function Interruptor({
  rotulo,
  alvo,
  ajuda,
  ligado: salvo,
  gravar,
  className = "",
}: {
  rotulo: string;
  /** De quem é, para o leitor de tela, quando há vários iguais. */
  alvo?: string;
  ajuda?: ReactNode;
  ligado: boolean;
  gravar: (ligado: boolean) => Promise<void>;
  className?: string;
}) {
  const id = useId();
  const [ligado, mostrar] = useOptimistic(salvo);
  const [falhou, setFalhou] = useState(false);
  const [, iniciar] = useTransition();

  function mudar() {
    setFalhou(false);
    iniciar(async () => {
      mostrar(!ligado);
      try {
        await gravar(!ligado);
      } catch {
        setFalhou(true);
      }
    });
  }

  return (
    <div className={className}>
      <button
        type="button"
        role="switch"
        aria-checked={ligado}
        aria-describedby={ajuda ? id : undefined}
        onClick={mudar}
        className="group flex min-h-10 items-center gap-3 rounded-controle text-left max-mesa:min-h-11"
      >
        <span aria-hidden="true" className="relative h-6 w-10 flex-none rounded-pilula border border-linha-campo bg-rebaixo transition-colors duration-120 group-aria-checked:border-acao group-aria-checked:bg-acao">
          <span className="absolute top-0.75 left-0.75 size-4 rounded-pilula bg-linha-campo transition-[translate,background-color] duration-120 ease-out group-aria-checked:translate-x-4 group-aria-checked:bg-acao-texto" />
        </span>
        <span>
          {rotulo}
          {alvo && <span className="sr-only">: {alvo}</span>}
        </span>
      </button>
      {ajuda && (
        <p id={id} className="text-meta text-tinta-3">
          {ajuda}
        </p>
      )}
      <p role="alert" className="text-meta text-erro empty:hidden">
        {falhou && "Não foi salvo. Tente de novo."}
      </p>
    </div>
  );
}
