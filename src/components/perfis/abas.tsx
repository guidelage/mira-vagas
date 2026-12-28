"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

const ABA =
  "relative flex h-11 items-center gap-2 text-tinta-2 transition-[color] duration-120 hover:text-tinta aria-[current=page]:font-semibold aria-[current=page]:text-tinta " +
  "aria-[current=page]:after:absolute aria-[current=page]:after:inset-x-0 aria-[current=page]:after:bottom-0 aria-[current=page]:after:h-0.5 aria-[current=page]:after:rounded-pilula aria-[current=page]:after:bg-acao";

/**
 * Uma aba por perfil. A aberta leva o traço na cor de ação, como em Conexões. Quando não
 * cabem, a fila rola de lado: o corte esmaece e, no mouse, ganha uma seta.
 */
export function Abas({
  perfis,
  ativo,
  aberto,
}: {
  perfis: readonly { id: string; name: string }[];
  ativo?: string;
  aberto?: string;
}) {
  const fila = useRef<HTMLUListElement>(null);
  const aba = useRef<HTMLAnchorElement>(null);
  const [resto, setResto] = useState({ antes: false, depois: false });

  useEffect(() => {
    // Só de lado: rolar também a página desfaria um link que leva a uma seção do perfil.
    const [lista, aberta] = [fila.current?.getBoundingClientRect(), aba.current?.getBoundingClientRect()];
    if (lista && aberta) fila.current?.scrollBy({ left: Math.min(0, aberta.left - lista.left) || Math.max(0, aberta.right - lista.right) });
  }, [aberto]);

  useEffect(() => {
    const lista = fila.current;
    if (!lista) return;
    const medir = () => {
      const antes = lista.scrollLeft > 1;
      const depois = lista.scrollLeft + lista.clientWidth < lista.scrollWidth - 1;
      setResto((atual) => (atual.antes === antes && atual.depois === depois ? atual : { antes, depois }));
    };
    const observador = new ResizeObserver(medir);
    observador.observe(lista);
    lista.addEventListener("scroll", medir, { passive: true });
    return () => {
      observador.disconnect();
      lista.removeEventListener("scroll", medir);
    };
  }, [perfis]);

  const rolar = (sentido: 1 | -1) =>
    fila.current?.scrollBy({
      left: sentido * fila.current.clientWidth * 0.7,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });

  return (
    <nav aria-label="Perfis cadastrados" className="relative z-1 w-full max-w-300 flex-none">
      <ul
        ref={fila}
        data-antes={resto.antes || undefined}
        data-depois={resto.depois || undefined}
        className="fila flex scroll-px-14 overflow-x-auto overscroll-x-contain gap-6 border-b border-linha px-4 mesa:px-8"
      >
        {perfis.map(({ id, name }) => (
          <li key={id} className="max-w-64 flex-none mesa:max-w-80">
            <Link
              ref={id === aberto ? aba : undefined}
              href={id === ativo ? "/perfis" : `/perfis/${id}`}
              aria-current={id === aberto ? "page" : undefined}
              title={name}
              className={ABA}
            >
              <span data-texto={name} className="guarda-negrito truncate">
                {name}
              </span>
              {id === ativo && <span className="text-meta font-normal text-tinta-3">ativo</span>}
            </Link>
          </li>
        ))}
      </ul>
      {resto.antes && <Seta sentido={-1} rolar={rolar} />}
      {resto.depois && <Seta sentido={1} rolar={rolar} />}
    </nav>
  );
}

/** Só para o mouse: no toque a fila se arrasta e no teclado ela segue o foco. */
function Seta({ sentido, rolar }: { sentido: 1 | -1; rolar: (sentido: 1 | -1) => void }) {
  const Icone = sentido === 1 ? ChevronRight : ChevronLeft;
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-hidden
      title={sentido === 1 ? "Ver mais perfis" : "Voltar aos primeiros perfis"}
      onClick={() => rolar(sentido)}
      className={`absolute bottom-px flex h-10 w-10 items-center justify-center rounded-controle text-tinta-2 hover:text-tinta pointer-coarse:hidden ${sentido === 1 ? "right-0" : "left-0"}`}
    >
      <Icone size={20} />
    </button>
  );
}
