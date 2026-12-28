"use client";

import { useEffect, useRef, useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";

export interface AbaDeConexoes {
  id: string;
  rotulo: string;
  /** Os ids dos grupos dentro dela: um link para "#cloudflare" abre a aba certa. */
  grupos: readonly string[];
  conteudo: ReactNode;
}

const acompanhar = (avisar: () => void) => {
  window.addEventListener("hashchange", avisar);
  window.addEventListener("popstate", avisar);
  return () => {
    window.removeEventListener("hashchange", avisar);
    window.removeEventListener("popstate", avisar);
  };
};

/** Conexões em abas. A aberta fica no endereço, então voltar e recarregar caem no mesmo lugar. */
export function Abas({ abas }: { abas: readonly AbaDeConexoes[] }) {
  const alvo = useSyncExternalStore(acompanhar, () => window.location.hash.slice(1), () => "");
  const aberta = abas.find(({ id, grupos }) => `aba-${id}` === alvo || grupos.includes(alvo)) ?? abas[0]!;
  const lista = useRef<HTMLDivElement>(null);

  // O grupo pedido estava em um painel escondido: só agora existe para onde rolar.
  useEffect(() => {
    if (alvo && !alvo.startsWith("aba-")) document.getElementById(alvo)?.scrollIntoView({ block: "start" });
  }, [alvo]);

  function abrir(id: string) {
    window.history.replaceState(null, "", `#aba-${id}`);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  }

  function aoTeclar(evento: KeyboardEvent) {
    const passo = { ArrowRight: 1, ArrowLeft: -1 }[evento.key];
    if (!passo) return;
    evento.preventDefault();
    const proxima = (abas.indexOf(aberta) + passo + abas.length) % abas.length;
    abrir(abas[proxima]!.id);
    lista.current?.querySelectorAll<HTMLElement>("[role=tab]")[proxima]?.focus();
  }

  return (
    <>
      <div ref={lista} role="tablist" aria-label="Conexões" onKeyDown={aoTeclar} className="grid grid-cols-[auto_auto_auto] justify-between gap-x-4 border-b border-linha px-4 mesa:flex mesa:justify-start mesa:gap-x-6 mesa:px-8">
        {abas.map(({ id, rotulo }) => (
          <button
            key={id}
            id={`tab-${id}`}
            type="button"
            role="tab"
            aria-selected={id === aberta.id}
            aria-controls={`painel-${id}`}
            tabIndex={id === aberta.id ? 0 : -1}
            onClick={() => abrir(id)}
            className="-mb-px flex min-h-12 items-center border-b-2 border-transparent text-left text-tinta-2 transition-[color,border-color] duration-120 ease-out hover:text-tinta aria-selected:border-acao aria-selected:font-semibold aria-selected:text-tinta"
          >
            <span data-texto={rotulo} className="guarda-negrito">
              {rotulo}
            </span>
          </button>
        ))}
      </div>
      <div className="relative flex-1 bg-superficie area-rola mesa:bg-transparent mesa:min-h-0 mesa:overflow-y-auto">
        {abas.map(({ id, conteudo }) => (
          <div key={id} id={`painel-${id}`} role="tabpanel" aria-labelledby={`tab-${id}`} hidden={id !== aberta.id} className="max-w-300 px-4 mesa:px-8">
            {conteudo}
          </div>
        ))}
      </div>
    </>
  );
}
