"use client";

import { stackByScore } from "@/lib/opportunities/select";
import { ALTURA, BASE, Escala } from "./escala";

const MAX_PONTOS = 4;

/**
 * A assinatura do MiraVagas: distribuição real de notas com o corte ajustável.
 * O desenho é SVG em porcentagem (sai pronto do servidor); a interação é um
 * range nativo por cima.
 */
export function Regua({
  itens,
  corte,
  selecionada,
  acima,
  aoMover,
  aoSoltar,
}: {
  itens: readonly { score: number | null }[];
  corte: number;
  selecionada: number | null;
  acima: number;
  aoMover: (corte: number) => void;
  aoSoltar: () => void;
}) {
  const pilhas = stackByScore(itens);
  const maior = Math.max(0, ...pilhas.map((pilha) => pilha.count));
  const emBarras = maior > MAX_PONTOS;
  const rotuloDireita = corte < 15;

  return (
    <div className="@container relative mx-4 rounded-controle outline-offset-4 has-focus-visible:outline-2 has-focus-visible:outline-acao mesa:mx-8">
      <div className="px-2">
        <svg width="100%" height={ALTURA} aria-hidden="true" className="block overflow-visible">
          <Escala />
          {pilhas.map(({ score, count }) => {
            const cor = score >= corte ? "tinta" : "linha-campo";
            const ativa = score === selecionada;
            if (emBarras) {
              const altura = Math.max(3, Math.round((count / maior) * 36));
              return (
                <line
                  key={score}
                  x1={`${score}%`}
                  x2={`${score}%`}
                  y1={BASE - 4}
                  y2={BASE - 4 - altura}
                  strokeWidth={2}
                  className={`transition-[stroke] duration-180 ease-out ${ativa ? "stroke-acao" : cor === "tinta" ? "stroke-tinta" : "stroke-linha-campo"}`}
                />
              );
            }
            return Array.from({ length: count }, (_, i) => (
              <circle
                key={`${score}-${i}`}
                cx={`${score}%`}
                cy={BASE - 8 - i * 9}
                r={ativa && i === 0 ? 4 : 3}
                className={`transition-[fill] duration-180 ease-out ${ativa && i === 0 ? "fill-acao" : cor === "tinta" ? "fill-tinta" : "fill-linha-campo"}`}
              />
            ));
          })}
          {/* Arrastada, a agulha fica no dedo. Mudada por um botão, ela anda até a nota. */}
          <g className="agulha" style={{ transform: `translateX(${corte}%)` }}>
            <line y1={2} y2={BASE + 14} strokeWidth={4} strokeLinecap="round" className="stroke-acao" />
            <text
            dx={rotuloDireita ? 10 : -10}
            y={11}
            textAnchor={rotuloDireita ? "start" : "end"}
            className="fill-acao text-meta font-semibold"
          >
            Corte {corte}
          </text>
          </g>
        </svg>
      </div>
      <input
        type="range"
        min={0}
        max={100}
        value={corte}
        aria-label="Nota de corte"
        aria-valuetext={`${corte}, ${acima} acima do corte`}
        onChange={(evento) => aoMover(evento.target.valueAsNumber)}
        onPointerUp={aoSoltar}
        onKeyUp={aoSoltar}
        onBlur={aoSoltar}
        className="indice-regua absolute inset-0 size-full"
      />
    </div>
  );
}
