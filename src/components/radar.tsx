"use client";

import { RefreshCw, Square } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { collectAction, scoreAction, stopAction } from "@/app/(app)/actions";
import type { Outcome, Radar } from "@/lib/radar";
import { Raios } from "./affect/pensando";
import { botao } from "./botao";

const INTERVALO = 2_500;
const plural = (total: number, um: string, varios: string) => `${total} ${total === 1 ? um : varios}`;

const novas = (total: number) => plural(total, "nova coletada", "novas coletadas");

/** O que o trabalho em segundo plano está fazendo. Números de verdade, sem porcentagem inventada. */
function andamento({ activity }: Radar): string | null {
  if (!activity) return null;
  const { phase, done, total, collected, notice, only, stopping } = activity;
  if (stopping) return "Parando. As notas que já começaram terminam.";
  if (phase === "collecting") return total === 0 ? "Abrindo as fontes" : `Coletando: ${done} de ${total} fontes prontas`;
  if (only) return ["Dando nota a este anúncio.", notice].filter(Boolean).join(" ");
  const nota = total === 0 ? "Separando o que falta avaliar" : `Dando nota: ${done} de ${total}`;
  return [collected === null ? null : `${novas(collected)}.`, `${nota}.`, notice].filter(Boolean).join(" ");
}

/** O mesmo, sem a contagem: o leitor de tela ouve cada fase uma vez, e não a cada nota. */
function fase({ activity }: Radar): string | null {
  if (!activity) return null;
  if (activity.stopping) return "Parando";
  if (activity.phase === "collecting") return "Coletando";
  return activity.total > 0 ? `Dando nota a ${plural(activity.total, "anúncio", "anúncios")}` : "Separando o que falta avaliar";
}

function resultado({ collected, scoring, problem }: Outcome): string {
  if (problem) return problem;
  const partes = [
    collected && (collected.inserted === 0 ? "Nada novo desta vez" : `${plural(collected.inserted, "novidade", "novidades")} nesta coleta`),
    collected?.failed ? `${plural(collected.failed, "fonte falhou", "fontes falharam")}` : null,
    scoring?.scored ? `${plural(scoring.scored, "anúncio ganhou nota", "anúncios ganharam nota")}` : null,
  ].filter(Boolean);
  return partes.length > 0 ? `${partes.join(", ")}.` : "Nenhum anúncio ganhou nota.";
}

/**
 * Pede a coleta ou as notas e acompanha até o fim. A tela se atualiza sozinha, então
 * o que chega já vai aparecendo; sair dela não interrompe nada.
 */
export function useRadar(perfilId: string, radar: Radar) {
  const router = useRouter();
  const [pedindo, iniciar] = useTransition();
  const [falhou, setFalhou] = useState(false);
  const ocupado = radar.activity !== null;
  // O resultado só interessa a quem viu acontecer: horas depois ele seria notícia velha.
  const [acompanhou, setAcompanhou] = useState(ocupado);
  if (ocupado && !acompanhou) setAcompanhou(true);

  useEffect(() => {
    if (!ocupado) return;
    const relogio = setInterval(() => router.refresh(), INTERVALO);
    return () => clearInterval(relogio);
  }, [ocupado, router]);

  const pedir = (acao: () => Promise<void>) => {
    if (ocupado || pedindo) return;
    setFalhou(false);
    setAcompanhou(true);
    iniciar(async () => {
      try {
        await acao();
      } catch {
        setFalhou(true);
      }
    });
  };

  const { activity } = radar;
  const dizer = (agora: string | null) =>
    falhou ? "O MiraVagas não conseguiu começar. Tente de novo." : (agora ?? (acompanhou && radar.outcome ? resultado(radar.outcome) : ""));
  return {
    ocupado: ocupado || pedindo,
    fase: activity?.phase ?? null,
    parando: activity?.stopping ?? false,
    /** Quanto já foi, de 0 a 1. `null` enquanto não dá para saber. */
    parte: activity && activity.total > 0 ? activity.done / activity.total : null,
    texto: dizer(andamento(radar)),
    anuncio: dizer(fase(radar)),
    coletar: () => pedir(() => collectAction(perfilId)),
    /** Todas as que faltam, ou só a deste anúncio. */
    darNotas: (anuncio?: string) => pedir(() => scoreAction(perfilId, anuncio)),
    parar: () => iniciar(() => stopAction(perfilId).catch(() => setFalhou(true))),
  };
}

export type Trabalho = ReturnType<typeof useRadar>;

/** Enquanto dá nota, o mesmo botão para: é a parte que gasta. */
export function Coletar({ radar, variante }: { radar: Trabalho; variante: "acao" | "linha" }) {
  const dandoNota = radar.fase === "scoring";
  const preso = dandoNota ? radar.parando : radar.ocupado;
  return (
    <button
      type="button"
      aria-disabled={preso}
      onClick={() => !preso && (dandoNota ? radar.parar() : radar.coletar())}
      className={botao(dandoNota ? "linha" : variante, "min-w-31 aria-disabled:cursor-default aria-disabled:opacity-60")}
    >
      {dandoNota ? <Square size={16} /> : radar.fase === "collecting" ? <Raios /> : <RefreshCw size={16} />}
      {dandoNota ? (radar.parando ? "Parando" : "Parar") : radar.fase === "collecting" ? "Coletando" : "Coletar"}
    </button>
  );
}

/** Traço de 2px sobre a linha que separa o cabeçalho. Não ocupa espaço, então nada pula. Cresce com o que já foi; sem conta, corre. */
export function Traco({ radar: { ocupado, parte } }: { radar: Trabalho }) {
  if (!ocupado) return null;
  return (
    <div aria-hidden="true" className="absolute inset-x-0 -top-px z-10 h-0.5 overflow-hidden">
      {parte === null ? (
        <div className="andamento h-full w-1/3 bg-acao" />
      ) : (
        <div className="h-full origin-left bg-acao transition-transform duration-180 ease-saida" style={{ transform: `scaleX(${Math.max(parte, 0.02)})` }} />
      )}
    </div>
  );
}
