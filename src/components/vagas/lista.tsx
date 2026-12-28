"use client";

import { FileText, Mail } from "lucide-react";
import type { KeyboardEvent, ReactNode } from "react";
import { age, payRate } from "@/lib/format";
import type { Opportunity, PendingReview } from "@/lib/opportunities/types";

export const idDaLinha = (id: string) => `linha-${id}`;

/** Uma linha da lista de decidir. */
export function Linha({
  id,
  ativa,
  focavel,
  aoAbrir,
  marca,
  titulo,
  detalhe,
  valor,
  origem,
}: {
  id: string;
  ativa: boolean;
  focavel: boolean;
  aoAbrir: (id: string) => void;
  marca: ReactNode;
  titulo: string;
  detalhe: string;
  valor?: string;
  origem: string;
}) {
  return (
    <button
      type="button"
      role="option"
      id={idDaLinha(id)}
      data-id={id}
      aria-selected={ativa}
      tabIndex={focavel ? 0 : -1}
      onClick={() => aoAbrir(id)}
      className="relative grid w-full grid-cols-[2.5rem_minmax(0,1fr)_auto] gap-x-4 rounded-controle px-2 py-3 text-left not-first:before:absolute not-first:before:top-0 not-first:before:right-2 not-first:before:left-16 not-first:before:border-t not-first:before:border-linha transition-[background-color,box-shadow] duration-120 hover:bg-rebaixo/50 mesa:aria-selected:bg-acao-suave mesa:aria-selected:before:hidden mesa:[&[aria-selected=true]+&]:before:hidden"
    >
      <span className="flex justify-end text-tinta-2">{marca}</span>
      <span>
        <span className="line-clamp-2 font-semibold wrap-anywhere">{titulo}</span>
        <span className="line-clamp-1 text-meta text-tinta-2">{detalhe}</span>
      </span>
      <span className="text-right">
        {valor && <span className="block whitespace-nowrap">{valor}</span>}
        <span className="block max-w-24 text-meta text-tinta-3 @md:max-w-none @md:whitespace-nowrap">{origem}</span>
      </span>
    </button>
  );
}

export function Grupo({ id, titulo, total, children }: { id: string; titulo: string; total: number; children: ReactNode }) {
  return (
    <div role="group" aria-labelledby={id}>
      <p id={id} className="flex justify-between px-2 pt-4 pb-2 text-meta mesa:pl-4 font-semibold text-tinta-2">
        {titulo}
        <span className="font-normal text-tinta-3">{total}</span>
      </p>
      <div role="presentation">{children}</div>
    </div>
  );
}

function detalhe(item: Opportunity): string {
  return item.track === "gig"
    ? `Freela · ${item.engagement}`
    : `${item.company ?? "Empresa não informada"} · ${item.location}`;
}

/** Setas, Home e End dentro de um listbox: a linha com foco é a que abre. */
export function andarNaLista(evento: KeyboardEvent<HTMLDivElement>, aoAbrir: (id: string, porTeclado: boolean) => void) {
  const linhas = [...evento.currentTarget.querySelectorAll<HTMLElement>("[role=option]")];
  const atual = linhas.indexOf(document.activeElement as HTMLElement);
  const destino = { ArrowDown: atual + 1, ArrowUp: atual - 1, Home: 0, End: linhas.length - 1 }[evento.key];
  if (destino === undefined) return;
  evento.preventDefault();
  const linha = linhas[Math.min(Math.max(destino, 0), linhas.length - 1)];
  if (!linha?.dataset.id) return;
  linha.focus();
  aoAbrir(linha.dataset.id, true);
}

export function Lista({
  pendentes,
  acima,
  semNota,
  ativo,
  agora,
  aoAbrir,
  vazio,
}: {
  pendentes: readonly PendingReview[];
  acima: readonly Opportunity[];
  semNota: readonly Opportunity[];
  ativo: string | null;
  agora: string;
  aoAbrir: (id: string, porTeclado?: boolean) => void;
  vazio: ReactNode;
}) {
  const ids = [...pendentes, ...acima, ...semNota].map((item) => item.id);
  const focavel = ativo && ids.includes(ativo) ? ativo : ids[0];

  const oportunidade = (item: Opportunity) => (
    <Linha
      key={item.id}
      id={item.id}
      ativa={item.id === ativo}
      focavel={item.id === focavel}
      aoAbrir={aoAbrir}
      marca={
        item.score === null ? (
          <span className="text-right text-meta text-tinta-3">sem nota</span>
        ) : (
          <span className="text-nota text-tinta">
            <span className="sr-only">Nota </span>
            {item.score}
          </span>
        )
      }
      titulo={item.title}
      detalhe={detalhe(item)}
      valor={item.pay ? payRate(item.pay) : "sem valor"}
      origem={`${item.source}, ${age(item.publishedAt, agora)}`}
    />
  );

  return (
    <div className="@container p-2">
      {ids.length > 0 && (
        <div role="listbox" aria-label="Para decidir" onKeyDown={(evento) => andarNaLista(evento, aoAbrir)}>
          {pendentes.length > 0 && (
            <Grupo id="grupo-pendentes" titulo="Esperando você" total={pendentes.length}>
              {pendentes.map((item) => {
                const Icone = item.kind === "proposal" ? Mail : FileText;
                return (
                  <Linha
                    key={item.id}
                    id={item.id}
                    ativa={item.id === ativo}
                    focavel={item.id === focavel}
                    aoAbrir={aoAbrir}
                    marca={<Icone size={20} className="mt-0.5" />}
                    titulo={item.title}
                    detalhe={item.status}
                    origem={age(item.updatedAt, agora)}
                  />
                );
              })}
            </Grupo>
          )}
          {acima.length > 0 && (
            <Grupo id="grupo-acima" titulo="Acima do corte" total={acima.length}>
              {acima.map(oportunidade)}
            </Grupo>
          )}
          {semNota.length > 0 && (
            <Grupo id="grupo-sem-nota" titulo="Ainda sem nota" total={semNota.length}>
              {semNota.map(oportunidade)}
            </Grupo>
          )}
        </div>
      )}
      {vazio}
    </div>
  );
}
