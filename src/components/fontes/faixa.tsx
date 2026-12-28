import { X } from "lucide-react";
import type { SourceRun } from "@/lib/collectors/status";
import { clock } from "@/lib/format";

const DIA = 86_400_000;
const HORA = 3_600_000;
const posicao = (iso: string, agora: number) => Math.min(Math.max((1 - (agora - Date.parse(iso)) / DIA) * 100, 0), 100);

/** Execuções a menos disto uma da outra cairiam uma em cima da outra: fica a mais nova. */
const PERTO = 1.6;

export type Desfecho = "inteira" | "metade" | "falhou" | "rodando";
export const desfecho = ({ status, problem }: SourceRun): Desfecho =>
  status === "running" ? "rodando" : status === "failed" ? "falhou" : problem ? "metade" : "inteira";

/** As horas cheias das últimas 24, com o relógio deste computador. A ponta direita é agora. */
export function Horas({ agora }: { agora: string }) {
  const fim = Date.parse(agora);
  const cheia = new Date(agora);
  cheia.setMinutes(0, 0, 0);
  const horas = Array.from({ length: 24 }, (_, i) => new Date(cheia.getTime() - i * HORA));
  return (
    <svg width="100%" height={40} aria-hidden="true" className="block overflow-visible">
      <line x1="0" x2="100%" y1={39} y2={39} className="stroke-linha-forte" />
      {horas.map((hora) => {
        const x = posicao(hora.toISOString(), fim);
        const h = hora.getHours();
        const grande = h % 3 === 0;
        return (
          <g key={hora.getTime()}>
            <line x1={`${x}%`} x2={`${x}%`} y1={39} y2={grande ? 27 : 33} className={grande ? "stroke-tinta-3" : "stroke-linha-forte"} />
            {grande && x > 3 && x < 93 && (
              <text x={`${x}%`} y={18} textAnchor="middle" className={`fill-tinta-3 text-legenda ${h % 6 ? "@max-4xl:hidden" : x > 80 ? "@max-lg:hidden" : ""}`}>
                {clock(hora.toISOString())}
              </text>
            )}
          </g>
        );
      })}
      <line x1="100%" x2="100%" y1={24} y2={40} strokeWidth={2} className="stroke-acao" />
      <text x="100%" y={18} textAnchor="end" className="fill-acao text-legenda font-semibold">
        agora
      </text>
    </svg>
  );
}

/**
 * Uma fonte nas últimas 24 horas. Coleta inteira é um traço alto; pela metade, um
 * traço baixo; falha abre um buraco na linha. A forma diz tudo sem a cor.
 */
export function Faixa({ runs, agora, resumo }: { runs: readonly SourceRun[]; agora: string; resumo: string }) {
  const fim = Date.parse(agora);
  const marcas = runs
    .map((run) => ({ id: run.id, x: posicao(run.startedAt, fim), tipo: desfecho(run), hora: clock(run.startedAt) }))
    .filter((marca, i, todas) => !todas.slice(0, i).some((nova) => Math.abs(nova.x - marca.x) < PERTO));
  return (
    <span role="img" aria-label={resumo} className="relative block h-10">
      <span className="absolute inset-x-0 top-1/2 border-t border-linha-forte" />
      <span className="absolute inset-y-0 right-0 w-0.5 translate-x-px bg-acao" />
      {marcas.map(({ id, x, tipo, hora }) =>
        tipo === "falhou" ? (
          <span key={id} title={`${hora}: falhou`} style={{ left: `${x}%` }} className="absolute top-1/2 grid h-10 w-7 -translate-1/2 place-items-center">
            <span className="grid h-5 w-7 place-items-center bg-superficie text-erro">
              <X size={16} />
            </span>
          </span>
        ) : (
          <span
            key={id}
            title={`${hora}: ${tipo === "metade" ? "veio pela metade" : tipo === "rodando" ? "rodando" : "veio inteira"}`}
            style={{ left: `${x}%` }}
            className={`absolute top-1/2 w-0.75 -translate-1/2 rounded-pilula ${tipo === "metade" ? "h-3 bg-alerta" : tipo === "rodando" ? "h-6 bg-acao" : "h-6 bg-ok"}`}
          />
        ),
      )}
    </span>
  );
}
