"use client";

import { Check } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { switchProfileAction } from "@/app/(app)/actions";
import { botao } from "../botao";

/** O mesmo que escolher no seletor da barra lateral, que acompanha na hora. */
export function Ativar({ perfil, ativo }: { perfil: { id: string }; ativo: boolean }) {
  const [falhou, setFalhou] = useState(false);
  const [ativando, iniciar] = useTransition();
  const estado = useRef<HTMLParagraphElement>(null);
  const pediu = useRef(false);

  // O botão dá lugar ao estado, então o foco passa para ele.
  useEffect(() => {
    if (ativo && pediu.current) estado.current?.focus();
    pediu.current = false;
  }, [ativo]);

  function ativar() {
    if (ativando) return;
    setFalhou(false);
    pediu.current = true;
    iniciar(async () => {
      try {
        await switchProfileAction(perfil.id);
      } catch {
        setFalhou(true);
      }
    });
  }

  return (
    <div className="mt-4">
      {ativo ? (
        <p ref={estado} tabIndex={-1} className="flex h-10 items-center gap-2 font-semibold">
          <Check size={16} className="text-ok" />
          Foco de busca atual
        </p>
      ) : (
        <button
          type="button"
          aria-busy={ativando}
          onClick={ativar}
          className={botao("acao", "w-full group-has-[form]/prontuario:border group-has-[form]/prontuario:border-linha-forte group-has-[form]/prontuario:bg-superficie group-has-[form]/prontuario:text-tinta")}
        >
          Usar como foco de busca
        </button>
      )}
      <p role="status" className="text-meta text-erro not-empty:pt-2">
        {falhou && "O foco de busca não foi trocado. Tente de novo."}
      </p>
    </div>
  );
}
