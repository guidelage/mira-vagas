"use client";

import { useId, useOptimistic, useState, useTransition } from "react";
import { saveFocusAction } from "@/app/(app)/perfis/actions";
import type { Focus } from "@/lib/profiles/types";
import { Seletor } from "../formulario";
import { FOCOS } from "./rotulos";

/** Vale na hora para as telas e para a coleta. Se o banco recusar, volta ao que estava salvo. */
export function Foco({ perfil }: { perfil: { id: string; focus: Focus } }) {
  const id = useId();
  const [atual, mostrar] = useOptimistic(perfil.focus);
  const [falhou, setFalhou] = useState(false);
  const [, iniciar] = useTransition();

  function escolher(valor: string) {
    setFalhou(false);
    iniciar(async () => {
      mostrar(valor as Focus);
      try {
        await saveFocusAction(perfil.id, valor as Focus);
      } catch {
        setFalhou(true);
      }
    });
  }

  return (
    <div className="mt-4">
      <label htmlFor={id} className="mb-1 block text-meta font-semibold text-tinta-2">
        O que procurar
      </label>
      <Seletor
        id={id}
        key={atual}
        name="focus"
        opcoes={Object.fromEntries(Object.entries(FOCOS).map(([valor, { nome }]) => [valor, nome]))}
        defaultValue={atual}
        onChange={escolher}
        aria-describedby={`${id}-ajuda`}
      />
      <p id={`${id}-ajuda`} className="mt-1 text-meta text-tinta-3">
        {FOCOS[atual].efeito}
      </p>
      <p role="alert" className="text-meta text-erro not-empty:pt-1">
        {falhou && "O foco não foi trocado. Tente de novo."}
      </p>
    </div>
  );
}
