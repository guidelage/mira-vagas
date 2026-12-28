"use client";

import { useSearchParams } from "next/navigation";
import { startTransition, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { idDaLinha } from "./lista";

/* O comportamento da mesa de leitura: lista à esquerda, folha à direita e o corte da régua. */

/** Mesmo valor de --breakpoint-mesa. */
export const duasColunas = () => window.matchMedia("(width >= 48rem)").matches;

const itemDoEndereco = () => new URLSearchParams(window.location.search).get("item");

function endereco(item: string | null) {
  const proximos = new URLSearchParams(window.location.search);
  if (item) proximos.set("item", item);
  else proximos.delete("item");
  const texto = proximos.toString();
  return texto ? `?${texto}` : window.location.pathname;
}

/**
 * O item aberto também vai para o endereço: o voltar do celular fecha a folha. Mas quem manda é
 * o estado. useSearchParams espera qualquer gravação em curso, e nesse intervalo a decisão cairia
 * no item anterior.
 */
export function useItemAberto() {
  const params = useSearchParams();
  const [pedidoId, setPedidoId] = useState(params.get("item"));
  const empilhou = useRef(false);
  useEffect(() => {
    const acompanhar = () => setPedidoId(itemDoEndereco());
    window.addEventListener("popstate", acompanhar);
    return () => window.removeEventListener("popstate", acompanhar);
  }, []);

  function abrir(id: string, porTeclado = false) {
    if (duasColunas()) {
      window.history.replaceState(null, "", endereco(id));
      setPedidoId(id);
    } else if (!porTeclado) {
      window.history.pushState(null, "", endereco(id));
      setPedidoId(id);
      empilhou.current = true;
    }
  }

  function fechar() {
    window.history.replaceState(null, "", endereco(null));
    setPedidoId(null);
  }

  function voltar() {
    if (empilhou.current) window.history.back();
    else fechar();
    empilhou.current = false;
  }

  return { pedidoId, abrir, fechar, voltar };
}

/** No celular a folha troca a tela inteira, então o foco acompanha a ida e a volta. */
export function useFocoDaFolha(aberta: boolean, pedidoId: string | null) {
  const abertoAntes = useRef<string | null>(null);
  const botaoVoltar = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const antes = abertoAntes.current;
    abertoAntes.current = aberta ? pedidoId : null;
    if (duasColunas()) return;
    if (aberta && !antes) botaoVoltar.current?.focus();
    if (!aberta && antes) document.getElementById(idDaLinha(antes))?.focus({ preventScroll: true });
  }, [aberta, pedidoId]);
  return botaoVoltar;
}

/** O corte anda na hora e só é salvo quando a pessoa solta. */
export function useCorte(salvo: number, gravar: (corte: number) => Promise<void>) {
  const [corte, setCorte] = useState(salvo);
  const [aviso, setAviso] = useState("");
  const corteSalvo = useRef(salvo);

  function mover(proximo: number) {
    setCorte(proximo);
    setAviso("");
  }

  function salvar(valor = corte) {
    if (valor === corteSalvo.current) return;
    const anterior = corteSalvo.current;
    corteSalvo.current = valor;
    startTransition(async () => {
      try {
        await gravar(valor);
      } catch {
        corteSalvo.current = anterior;
        setAviso("O corte não foi salvo. Mova de novo para tentar outra vez.");
      }
    });
  }

  /** O botão some quando a lista aparece, então o foco vai para a linha que ele revelou. */
  function baixar(valor: number, revelada: string | undefined) {
    flushSync(() => mover(valor));
    if (revelada) document.getElementById(idDaLinha(revelada))?.focus();
    salvar(valor);
  }

  return { corte, aviso, mover, salvar, baixar, limparAviso: () => setAviso("") };
}
