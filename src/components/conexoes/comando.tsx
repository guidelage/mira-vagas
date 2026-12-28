"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { copyText } from "@/lib/copy";
import { BotaoIcone } from "../formulario";

/** Linha para colar em outro lugar: comando, endereço ou chave. */
export function Comando({ rotulo, texto }: { rotulo: string; texto: string }) {
  const [estado, setEstado] = useState<"" | "copiado" | "falhou">("");
  const copiar = () =>
    copyText(texto).then(
      () => setEstado("copiado"),
      () => setEstado("falhou"),
    );
  return (
    <div>
      <p className="mb-1 text-meta font-semibold text-tinta-2">{rotulo}</p>
      <div className="flex items-start gap-1 rounded-controle bg-rebaixo">
        <code className="min-w-0 flex-1 px-2 py-2.5 font-mono text-meta wrap-anywhere select-all">{texto}</code>
        <BotaoIcone rotulo={`Copiar: ${rotulo}`} onClick={copiar}>
          {estado === "copiado" ? <Check size={16} className="text-ok" /> : <Copy size={16} />}
        </BotaoIcone>
      </div>
      <p role="status" className={estado === "falhou" ? "mt-1 text-meta text-erro" : "sr-only"}>
        {estado === "copiado" ? "Copiado." : estado === "falhou" ? "Não deu para copiar. Selecione o texto." : ""}
      </p>
    </div>
  );
}
