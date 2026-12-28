"use client";

import { PanelLeft } from "lucide-react";
import { useState } from "react";
import { COOKIES, savePreference } from "@/lib/preferences";
import { botao } from "../botao";

export function Recolher({ inicial }: { inicial: boolean }) {
  const [recolhida, setRecolhida] = useState(inicial);

  function alternar(comPonteiro: boolean) {
    const proxima = !recolhida;
    setRecolhida(proxima);
    const conteudo = document.querySelector("main");
    const antes = conteudo?.getBoundingClientRect().left ?? 0;
    if (proxima) document.documentElement.dataset.barra = "recolhida";
    else delete document.documentElement.dataset.barra;
    savePreference(COOKIES.sidebar, proxima ? "recolhida" : "aberta");
    // A largura muda de uma vez e a tela desliza por cima: animar a largura refaria a página a cada quadro.
    if (!conteudo || !comPonteiro || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    conteudo.animate([{ transform: `translateX(${antes - conteudo.getBoundingClientRect().left}px)` }, { transform: "none" }], { duration: 260, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
  }

  const rotulo = recolhida ? "Abrir a barra lateral" : "Recolher a barra lateral";
  return (
    <button
      type="button"
      onClick={({ detail }) => alternar(detail > 0)}
      aria-expanded={!recolhida}
      aria-label={rotulo}
      title={rotulo}
      className={botao("fantasma", "w-10 max-larga:hidden")}
    >
      <PanelLeft size={16} />
    </button>
  );
}
