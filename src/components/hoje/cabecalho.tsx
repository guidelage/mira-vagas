"use client";

import type { ReactNode } from "react";
import type { Radar } from "@/lib/radar";
import { Moldura } from "../moldura";
import { Coletar, useRadar } from "../radar";

/** O alto de Hoje. Fica no navegador porque a coleta pode estar correndo, e o resumo anda com ela. */
export function Cabecalho({ perfilId, radar, contexto, resumo }: { perfilId: string; radar: Radar; contexto: string; resumo: ReactNode }) {
  const trabalho = useRadar(perfilId, radar);
  return (
    <>
      <Moldura
        contexto={contexto}
        titulo="Hoje"
        resumoVivo
        resumo={trabalho.texto || resumo}
        controles={<Coletar radar={trabalho} variante="linha" />}
      />
      <p role="status" className="sr-only">
        {trabalho.anuncio}
      </p>
    </>
  );
}
