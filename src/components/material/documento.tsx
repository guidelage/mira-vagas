"use client";

import { Check, CircleCheck, Minus } from "lucide-react";
import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { MAX_TEXT, review, type FactRef, type Ground, type Line, type LineKind } from "@/lib/materials/lines";
import { findAvoided } from "@/lib/materials/avoid";
import { botao } from "../botao";
import { Seletor } from "../formulario";

const NOMES: Record<LineKind, string> = { title: "Título", section: "Seção", role: "Cargo", item: "Item", text: "Texto" };

const LETRA: Record<LineKind, string> = {
  title: "text-secao",
  section: "text-secao",
  role: "font-semibold",
  item: "",
  text: "",
};

const semear = () => `n${Math.random().toString(36).slice(2, 10)}`;
/** Depois de Enter: item continua item; título e cargo abrem um item. */
const seguinte = (kind: LineKind): LineKind => (kind === "text" ? "text" : "item");

/**
 * O documento à esquerda e, ao lado de cada linha, o fato que a comprova. Em tela
 * estreita a prova desce para baixo da linha (DESIGN.md, 6.2).
 */
export function Documento({
  lines,
  aoMudar,
  base,
  proibidos,
  lista,
  cabeca,
  travado,
  curriculo,
}: {
  lines: readonly Line[];
  aoMudar: (lines: Line[]) => void;
  base: Ground;
  proibidos: readonly string[];
  /** Os fatos confirmados, para ligar a uma linha. */
  lista: readonly FactRef[];
  cabeca: ReactNode;
  travado: boolean;
  /** No currículo toda linha nova afirma algo. Na mensagem, só se falar da pessoa. */
  curriculo: boolean;
}) {
  const caixa = useRef<HTMLDivElement>(null);
  /** Para onde o cursor vai depois que a linha nasce ou some. */
  const foco = useRef<{ id: string; ponto: number } | null>(null);
  useLayoutEffect(() => {
    if (!foco.current) return;
    const { id, ponto } = foco.current;
    foco.current = null;
    const campo = caixa.current?.querySelector<HTMLTextAreaElement>(`#linha-${id}`);
    campo?.focus();
    campo?.setSelectionRange(ponto, ponto);
  }, [lines]);

  const trocar = (id: string, mudanca: Partial<Line>) => aoMudar(lines.map((line) => (line.id === id ? { ...line, ...mudanca } : line)));
  /** O "Está certo" valia para o texto de antes. */
  const escrever = (line: Line, text: string) => trocar(line.id, { text: text.replace(/\s*\n\s*/g, " "), confirmed: undefined });
  const tirar = (indice: number) => {
    const vizinha = lines[indice - 1] ?? lines[indice + 1];
    if (vizinha) foco.current = { id: vizinha.id, ponto: vizinha.text.length };
    aoMudar(lines.filter((_, i) => i !== indice));
  };

  function aoTeclar(evento: KeyboardEvent<HTMLTextAreaElement>, line: Line, indice: number) {
    const { selectionStart, selectionEnd, value } = evento.currentTarget;
    if (evento.key === "Enter" && !evento.nativeEvent.isComposing) {
      evento.preventDefault();
      const nova: Line = { id: semear(), kind: seguinte(line.kind), text: value.slice(selectionEnd).trimStart(), factIds: value.slice(selectionEnd).trim() ? line.factIds : [], claim: curriculo };
      foco.current = { id: nova.id, ponto: 0 };
      aoMudar(lines.flatMap((outra, i) => (i === indice ? [{ ...outra, text: value.slice(0, selectionStart).trimEnd() }, nova] : [outra])));
    } else if (evento.key === "Backspace" && value === "" && lines.length > 1) {
      evento.preventDefault();
      tirar(indice);
    }
  }

  return (
    <div ref={caixa} className="@container mx-auto w-full max-w-240">
      {cabeca}
      <ul className="grid gap-1">
        {lines.map((line, indice) => {
          const { standing, facts, problem } = review(line, base);
          const proibidosAqui = findAvoided(line.text, proibidos);
          const margem = `margem-${line.id}`;
          return (
            <li
              key={line.id}
              className={`grid gap-x-8 @2xl:grid-cols-[minmax(0,1fr)_17rem] ${line.kind === "section" ? "mt-6 border-t border-linha pt-4 first:mt-0 first:border-0 first:pt-0" : line.kind === "role" ? "mt-3" : ""}`}
            >
              <div className="flex min-w-0 items-baseline">
                {line.kind === "item" && (
                  <span aria-hidden="true" className="-mr-1 pl-2 text-tinta-3">
                    •
                  </span>
                )}
                <div data-texto={line.text} className={`linha-doc min-w-0 flex-1 ${LETRA[line.kind]}`}>
                  <textarea
                    id={`linha-${line.id}`}
                    rows={1}
                    value={line.text}
                    readOnly={travado}
                    maxLength={MAX_TEXT}
                    aria-label={`${NOMES[line.kind]}, linha ${indice + 1} de ${lines.length}`}
                    aria-describedby={margem}
                    onChange={(evento) => escrever(line, evento.target.value)}
                    onKeyDown={(evento) => !travado && aoTeclar(evento, line, indice)}
                  />
                </div>
              </div>
              <div id={margem} className="min-w-0 px-2 text-meta text-tinta-2 not-empty:pb-3 @2xl:px-0 @2xl:pt-1.5 @2xl:not-empty:pb-1">
                {standing === "proven" && (
                  <Prova icone={<Check size={16} className="text-ok" role="img" aria-label="Comprovado por" />}>{facts.map(({ label }) => label).join("; ")}</Prova>
                )}
                {standing === "yours" && (
                  <Prova icone={<CircleCheck size={16} className="text-tinta-3" />}>Confirmada por você</Prova>
                )}
                {standing === "unproven" && (
                  <Prova icone={<Minus size={16} className="text-alerta" />}>
                    <span className="font-semibold text-tinta">{problem}</span>
                    {!travado && (
                      <span className="mt-1 flex flex-wrap items-center gap-x-1">
                        <Seletor
                          key={line.factIds.length}
                          name={`fato-${line.id}`}
                          aria-label={`Fato que comprova a linha ${indice + 1}`}
                          opcoes={{ "": "Ligar a fato", ...Object.fromEntries(lista.filter(({ id }) => !line.factIds.includes(id)).map(({ id, label }) => [id, label])) }}
                          onChange={(id) => id && trocar(line.id, { factIds: [...line.factIds, id], claim: true })}
                          className="w-full max-w-56 max-mesa:w-40"
                        />
                        <button type="button" onClick={() => trocar(line.id, { confirmed: true })} className={botao("fantasma", "text-meta mesa:-ml-2 mesa:h-8")}>
                          Está certo
                        </button>
                        <button type="button" onClick={() => tirar(indice)} className={botao("fantasma", "text-meta mesa:h-8")}>
                          Tirar
                        </button>
                      </span>
                    )}
                  </Prova>
                )}
                {proibidosAqui.length > 0 && (
                  <Prova icone={<Minus size={16} className="text-alerta" />}>
                    <span className="font-semibold text-tinta">Na sua lista negra:</span> {proibidosAqui.join(", ")}
                  </Prova>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Prova({ icone, children }: { icone: ReactNode; children: ReactNode }) {
  return (
    <div className="flex gap-2">
      <span className="mt-0.5 flex-none">{icone}</span>
      <div className="min-w-0 wrap-anywhere">{children}</div>
    </div>
  );
}
