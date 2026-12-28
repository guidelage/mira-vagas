"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { copyText } from "@/lib/copy";
import { botao } from "./botao";

/** Copia e diz que copiou, no próprio botão. O rótulo original guarda o lugar, então nada ao lado se mexe. */
export function Copiar({ texto, rotulo = "Copiar link", className = "" }: { texto: string; rotulo?: string; className?: string }) {
  const [estado, setEstado] = useState<"" | "copiado" | "falhou">("");
  const recado = estado === "copiado" ? "Copiado" : estado === "falhou" ? "Não copiou" : "";
  return (
    <button
      type="button"
      onClick={() => void copyText(texto).then(() => setEstado("copiado"), () => setEstado("falhou"))}
      onBlur={() => setEstado("")}
      className={botao("linha", className)}
    >
      {estado === "copiado" ? <Check size={16} className="flex-none text-ok" /> : <Copy size={16} className="flex-none" />}
      <span className="grid text-left">
        <span className={`col-start-1 row-start-1 ${recado ? "invisible" : ""}`}>{rotulo}</span>
        <span aria-live="polite" className="col-start-1 row-start-1">
          {recado}
        </span>
      </span>
    </button>
  );
}
