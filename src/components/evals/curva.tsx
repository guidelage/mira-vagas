import { percent } from "@/lib/format";
import type { Band } from "@/lib/evals/calibration";
import { ALTURA, BASE, Escala } from "../escala";

/** Espaço para o rótulo do corte, e a altura de 0% a 100%. */
const TOPO = 40;
const CAMPO = 200;
const CHAO = TOPO + CAMPO;

interface Ponto {
  mean: number;
  y: number;
}

const ANTES = { dx: -10, textAnchor: "end" as const };
const DEPOIS = { dx: 10, textAnchor: "start" as const };

/** Onde a linha não passa por cima do rótulo. `null` quando ele bateria no do ponto anterior: a tabela tem o número. */
function lugarDoRotulo(ponto: Ponto, antes?: Ponto, depois?: Ponto) {
  if (antes && ponto.mean - antes.mean < 7) return null;
  const lados = [antes, depois].map((vizinho) => Math.sign((vizinho?.y ?? ponto.y) - ponto.y));
  const [esquerda, direita] = lados as [number, number]; // -1: o vizinho está mais alto no desenho
  if (esquerda * direita < 0) return { dy: -8, ...(direita < 0 ? ANTES : DEPOIS) };
  if (esquerda >= 0 && direita >= 0) return { dy: -12 };
  if (ponto.y <= CHAO - 28) return { dy: 22 };
  if (esquerda === direita) return { dy: -12 };
  return { dy: -6, ...(direita < 0 ? ANTES : DEPOIS) };
}

/**
 * A nota que a IA deu, no eixo da régua, contra quanto a pessoa aprovou. Um ponto
 * por faixa de dez. Os números estão na tabela logo abaixo, por isso o desenho
 * pode ficar fora do leitor de tela.
 */
export function Curva({ faixas, corte }: { faixas: readonly Band[]; corte: number }) {
  const pontos = faixas.map((faixa) => ({ ...faixa, x: `${faixa.mean}%`, y: CHAO - (faixa.up / faixa.total) * CAMPO }));
  const rotuloDireita = corte < 15;
  return (
    <figure className="@container">
      <p className="mb-2 text-meta text-tinta-3">Quanto você aprovou</p>
      <div className="pr-2 pl-12">
        <svg width="100%" height={CHAO + ALTURA - BASE} aria-hidden="true" className="block overflow-visible">
          {[0, 50, 100].map((taxa) => {
            const y = CHAO - (taxa / 100) * CAMPO;
            return (
              <g key={taxa}>
                {taxa > 0 && <line x1="0" x2="100%" y1={y} y2={y} className="stroke-linha" />}
                <text x="-12" y={y + 4} textAnchor="end" className="fill-tinta-3 text-legenda">
                  {taxa}%
                </text>
              </g>
            );
          })}
          <g transform={`translate(0 ${CHAO - BASE})`}>
            <Escala />
          </g>
          <line x1="0" x2="100%" y1={CHAO} y2={TOPO} strokeDasharray="2 6" className="stroke-linha-campo" />
          <line x1={`${corte}%`} x2={`${corte}%`} y1={0} y2={CHAO + 14} strokeWidth={2} strokeLinecap="round" className="stroke-acao" />
          <text
            x={`${corte}%`}
            dx={rotuloDireita ? 8 : -8}
            y={11}
            textAnchor={rotuloDireita ? "start" : "end"}
            className="fill-acao text-meta font-semibold"
          >
            Corte {corte}
          </text>
          {pontos.slice(1).map((ponto, i) => {
            const anterior = pontos[i]!;
            return (
              <line key={ponto.from} x1={anterior.x} y1={anterior.y} x2={ponto.x} y2={ponto.y} strokeWidth={2} strokeLinecap="round" className="stroke-tinta" />
            );
          })}
          {pontos.map(({ from, to, x, y, up, total, mean }, i) => {
            const rotulo = lugarDoRotulo({ mean, y }, pontos[i - 1], pontos[i + 1]);
            return (
              <g key={from}>
                <circle cx={x} cy={y} r={5} strokeWidth={2} className={`stroke-superficie ${mean >= corte ? "fill-tinta" : "fill-linha-campo"}`} />
                {rotulo && (
                  <text
                    x={x}
                    y={y}
                    textAnchor="middle"
                    {...rotulo}
                    strokeWidth={4}
                    paintOrder="stroke"
                    className="fill-tinta-2 stroke-superficie text-legenda @max-lg:hidden"
                  >
                    {up} de {total}
                  </text>
                )}
                <circle cx={x} cy={y} r={16} className="fill-transparent">
                  <title>{`Notas de ${from} a ${to}: você aprovou ${up} de ${total}, ${percent(up, total)}`}</title>
                </circle>
              </g>
            );
          })}
        </svg>
      </div>
      <figcaption className="mt-2 text-meta text-tinta-2">
        Nota da IA. No tracejado, aprovação e nota seriam iguais: abaixo dele a IA foi generosa, acima foi rigorosa.
      </figcaption>
    </figure>
  );
}
