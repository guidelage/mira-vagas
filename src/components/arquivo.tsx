"use client";

import { Archive, X } from "lucide-react";
import { startTransition, useEffect, useOptimistic, useRef, useState } from "react";
import { archiveAction, restoreAction } from "@/app/(app)/actions";
import { age, integer, payRate } from "@/lib/format";
import type { Archived } from "@/lib/opportunities/archive";
import type { Aviso } from "./affect/avisos";
import { botao } from "./botao";
import { ETAPAS } from "./esteira/rotulos";
import { Janela, useFecharJanela } from "./janela";

type Situacao = "arquivada" | "voltou" | "escondida" | "falhou";
const RECADOS: Record<Situacao, (titulo: string) => string> = {
  arquivada: (titulo) => `Arquivada: ${titulo}.`,
  voltou: (titulo) => `De volta ao lugar: ${titulo}.`,
  escondida: (titulo) => `Restaurada, mas uma regra do seu perfil ainda esconde: ${titulo}.`,
  falhou: (titulo) => `Não foi salvo. Tente de novo: ${titulo}.`,
};

/** Arquivar e restaurar, em Vagas e na Esteira: some na hora, volta se o banco recusar, e dá para desfazer. */
export function useArquivo() {
  const [fora, marcar] = useOptimistic<ReadonlySet<string>, { id: string; sai: boolean }>(new Set<string>(), (atuais, { id, sai }) => {
    const proximos = new Set(atuais);
    if (sai) proximos.add(id);
    else proximos.delete(id);
    return proximos;
  });
  const [ultima, setUltima] = useState<{ id: string; titulo: string; situacao: Situacao } | null>(null);
  const botaoDesfazer = useRef<HTMLButtonElement>(null);

  function gravar(item: { id: string; title: string }, sai: boolean) {
    const contar = (situacao: Situacao) => setUltima({ id: item.id, titulo: item.title, situacao });
    contar(sai ? "arquivada" : "voltou");
    startTransition(async () => {
      marcar({ id: item.id, sai });
      try {
        if (sai) await archiveAction(item.id);
        else if (!(await restoreAction(item.id))) contar("escondida");
      } catch {
        contar("falhou");
      }
    });
  }

  // O que tinha o foco acabou de sair da tela.
  useEffect(() => {
    if (!ultima) return;
    if (ultima.situacao === "arquivada") botaoDesfazer.current?.focus({ preventScroll: true });
    const prazo = setTimeout(() => setUltima(null), 12_000);
    return () => clearTimeout(prazo);
  }, [ultima]);

  const recado = ultima && RECADOS[ultima.situacao](ultima.titulo);
  const avisos: Aviso[] =
    ultima && recado
      ? [
          {
            id: "arquivo",
            texto: recado,
            acao: ultima.situacao === "arquivada" && (
              <button ref={botaoDesfazer} type="button" onClick={() => gravar({ id: ultima.id, title: ultima.titulo }, false)} className={botao("fantasma", "text-acao!")}>
                Desfazer
              </button>
            ),
          },
        ]
      : [];
  return { fora, arquivar: (item: { id: string; title: string }) => gravar(item, true), restaurar: (item: { id: string; title: string }) => gravar(item, false), avisos, recado };
}

function Lista({ itens, agora, aoRestaurar, recado }: { itens: readonly Archived[]; agora: string; aoRestaurar: (item: Archived) => void; recado: string | null }) {
  const fechar = useFecharJanela(() => {});
  const titulo = useRef<HTMLHeadingElement>(null);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <button type="button" onClick={fechar} className="flex h-12 flex-none items-center gap-2 px-4 font-semibold text-acao -outline-offset-2 mesa:px-6">
        <X size={20} />
        Fechar
      </button>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-4 pb-8 mesa:px-6">
        <h2 ref={titulo} id="titulo-arquivadas" tabIndex={-1} className="text-nota outline-none">
          Arquivadas
        </h2>
        <p className="mt-1 text-tinta-2">Fora de Vagas, da Esteira e das contas de Hoje. Restaurar devolve à etapa em que cada uma estava.</p>
        <p role="status" className="text-meta text-tinta-2 not-empty:mt-2 wrap-anywhere">
          {recado}
        </p>
        {itens.length === 0 ? (
          <p className="mt-6 text-tinta-3">Nenhuma arquivada.</p>
        ) : (
          <ul className="mt-4">
            {itens.map((item) => (
              <li key={item.id} className="flex items-start gap-4 border-t border-linha py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold wrap-anywhere">
                    {item.url ? (
                      <a href={item.url} target="_blank" rel="noreferrer" className="hover:underline hover:underline-offset-3 max-mesa:inline-flex max-mesa:min-h-11 max-mesa:items-center pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center">
                        {item.title}
                      </a>
                    ) : (
                      item.title
                    )}
                  </p>
                  <p className="text-meta text-tinta-2 wrap-anywhere">{[item.company, item.pay && payRate(item.pay)].filter(Boolean).join(", ") || (item.track === "gig" ? "Freela" : "Empresa não informada")}</p>
                  <p className="text-meta text-tinta-3">
                    {ETAPAS[item.stage].nome}, arquivada {age(item.archivedAt, agora)}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={`Restaurar ${item.title}`}
                  onClick={() => {
                    titulo.current?.focus({ preventScroll: true });
                    aoRestaurar(item);
                  }}
                  className={botao("linha", "flex-none")}
                >
                  Restaurar
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/** O botão discreto e a lista do que foi guardado. Sem nada guardado, não aparece. */
export function Arquivadas({ itens, agora, aoRestaurar, recado, className = "" }: { itens: readonly Archived[]; agora: string; aoRestaurar: (item: Archived) => void; recado: string | null; className?: string }) {
  const [aberta, setAberta] = useState(false);
  if (itens.length === 0 && !aberta) return null;
  return (
    <>
      <button type="button" onClick={() => setAberta(true)} className={botao("fantasma", className)}>
        <Archive size={16} aria-hidden="true" className="max-[26rem]:hidden" />
        Arquivadas ({integer(itens.length)})
      </button>
      {aberta && (
        <Janela titulo="titulo-arquivadas" aoFechar={() => setAberta(false)} className="gaveta">
          <Lista itens={itens} agora={agora} aoRestaurar={aoRestaurar} recado={recado} />
        </Janela>
      )}
    </>
  );
}
