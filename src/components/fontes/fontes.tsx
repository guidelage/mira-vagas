"use client";

import { ChevronDown, ExternalLink, X } from "lucide-react";
import type { ReactNode } from "react";
import type { SourceHealth, SourceRun, SourcesStatus } from "@/lib/collectors/status";
import { age, clock, duration, integer, moment } from "@/lib/format";
import type { ProfileSummary } from "@/lib/profiles/types";
import type { Radar } from "@/lib/radar";
import { botao } from "../botao";
import { LINHA, NOME, NUMERO, Tabela } from "../evals/tabela";
import { Moldura } from "../moldura";
import { FOCOS } from "../perfis/rotulos";
import { Coletar, Traco, useRadar } from "../radar";
import { desfecho, Faixa, Horas, type Desfecho } from "./faixa";

const GRADE = "grid gap-x-8 @3xl:grid-cols-[12rem_minmax(0,1fr)_16rem_1rem]";
const ESTADO: Record<Desfecho, { texto: string; cor: string }> = {
  inteira: { texto: "No ar", cor: "bg-ok" },
  metade: { texto: "Veio pela metade", cor: "bg-alerta" },
  falhou: { texto: "Falhou", cor: "bg-erro" },
  rodando: { texto: "Coletando", cor: "bg-acao" },
};

const contagem = ({ found, inserted }: SourceRun) => `${integer(found)} ${found === 1 ? "lido" : "lidos"}, ${integer(inserted)} ${inserted === 1 ? "novo" : "novos"}`;

/** O que o leitor de tela ouve no lugar do desenho. */
function emPalavras(runs: readonly SourceRun[]): string {
  if (runs.length === 0) return "Nenhuma coleta nas últimas 24 horas";
  const falhas = runs.filter((run) => desfecho(run) === "falhou").length;
  return `${runs.length} ${runs.length === 1 ? "coleta" : "coletas"} nas últimas 24 horas, ${falhas === 0 ? "nenhuma falhou" : `${falhas} com falha`}`;
}

function Situacao({ fonte: { runs, last }, agora }: { fonte: SourceHealth; agora: string }) {
  const atual = runs.find(({ status }) => status === "running") ?? last;
  if (!atual) return <span className="text-meta text-tinta-3">Ainda não rodou</span>;
  const tipo = desfecho(atual);
  const { texto, cor } = ESTADO[tipo];
  return (
    <span className="block text-meta">
      <span className="flex items-baseline gap-2">
        <span aria-hidden="true" className={`size-2 flex-none rounded-pilula ${cor}`} />
        <span>
          <span className="font-semibold">{texto}</span>
          {tipo !== "rodando" && <span className="text-tinta-2">, {age(atual.startedAt, agora)}</span>}
        </span>
      </span>
      {tipo !== "rodando" && <span className="ml-4 line-clamp-3 text-tinta-2 wrap-anywhere">{tipo === "inteira" ? contagem(atual) : atual.problem}</span>}
    </span>
  );
}

function Nome({ fonte: { name, about } }: { fonte: SourceHealth }) {
  return (
    <span className="block min-w-0">
      <span className="block font-semibold">{name}</span>
      <span className="block text-meta text-tinta-2">{about}</span>
    </span>
  );
}

function Historico({ fonte: { name, home, runs, last } }: { fonte: SourceHealth }) {
  return (
    <div className="grid justify-items-start gap-4 pb-6">
      {runs.length > 0 ? (
        <Tabela
          legenda={`Coletas de ${name} nas últimas 24 horas`}
          colunas={[{ titulo: "Hora" }, { titulo: "Resultado", texto: true }, { titulo: "Lidos" }, { titulo: "Novos" }, { titulo: "Duração", classe: "@max-lg:hidden" }]}
        >
          <tbody>
            {runs.map((run) => {
              const tipo = desfecho(run);
              return (
                <tr key={run.id} className={`${LINHA} align-top`}>
                  <th scope="row" className={NOME}>
                    {clock(run.startedAt)}
                  </th>
                  <td className="py-3 pr-4 wrap-anywhere">
                    {tipo === "inteira" ? "Veio inteira" : tipo === "rodando" ? "Coletando" : `${ESTADO[tipo].texto}. ${run.problem ?? ""}`}
                  </td>
                  <td className={NUMERO}>{integer(run.found)}</td>
                  <td className={NUMERO}>{integer(run.inserted)}</td>
                  <td className={`${NUMERO} @max-lg:hidden`}>
                    {run.finishedAt ? duration(Date.parse(run.finishedAt) - Date.parse(run.startedAt)) : ""}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </Tabela>
      ) : (
        <p className="text-meta text-tinta-2">
          Nenhuma coleta nas últimas 24 horas. {last && `A última foi em ${moment(last.startedAt)}: ${contagem(last)}.`}
        </p>
      )}
      <a href={home} target="_blank" rel="noreferrer" className={botao("linha")}>
        Abrir {name}
        <ExternalLink size={16} />
      </a>
    </div>
  );
}

/** Parada sem culpa dela: só anuncia em outro estado. */
function Parada({ fonte, children }: { fonte: SourceHealth; children: ReactNode }) {
  return (
    <li className="border-t border-linha py-4 first:border-t-0">
      <div className={`${GRADE} items-center gap-y-2`}>
        <Nome fonte={fonte} />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-meta text-tinta-2 @3xl:col-span-3">{children}</div>
      </div>
    </li>
  );
}

function Fonte({ fonte, agora, local }: { fonte: SourceHealth; agora: string; local: string | null }) {
  if (fonte.idle === "state") {
    return (
      <Parada fonte={fonte}>
        <p>Fica de fora porque este perfil procura em {local}.</p>
      </Parada>
    );
  }
  return (
    <li className="border-t border-linha first:border-t-0">
      <details className="group">
        <summary className={`${GRADE} list-none items-center gap-y-1 rounded-controle py-3 [&::-webkit-details-marker]:hidden`}>
          <Nome fonte={fonte} />
          <Faixa runs={fonte.runs} agora={agora} resumo={emPalavras(fonte.runs)} />
          <span className="flex items-start justify-between gap-4 @3xl:contents">
            <Situacao fonte={fonte} agora={agora} />
            <ChevronDown size={16} aria-hidden="true" className="mt-0.75 text-tinta-3 transition-transform duration-180 ease-saida group-open:rotate-180 @3xl:mt-0" />
          </span>
        </summary>
        <Historico fonte={fonte} />
      </details>
    </li>
  );
}

export function Fontes({
  fontes,
  estado,
  radar,
  agora,
  perfil,
  local,
}: {
  fontes: readonly SourceHealth[];
  /** A mesma conta que a barra lateral mostra. */
  estado: SourcesStatus;
  radar: Radar;
  agora: string;
  perfil: ProfileSummary;
  local: string | null;
}) {
  const trabalho = useRadar(perfil.id, radar);
  const novos = fontes.filter(({ idle }) => idle === null).flatMap(({ runs }) => runs).reduce((total, { inserted }) => total + inserted, 0);
  return (
    <div className="flex flex-1 flex-col mesa:h-full">
      <Moldura
        contexto={`${perfil.name}, ${FOCOS[perfil.focus].nome.toLowerCase()}${perfil.sample ? ". Dados de exemplo." : ""}`}
        titulo="Fontes"
        resumo={
          trabalho.texto ||
          (estado.total === 0 ? (
            "Nenhuma coleta ainda. A primeira leva menos de um minuto e não gasta IA."
          ) : (
            <>
              <strong className="font-semibold text-tinta">
                {estado.online} de {estado.total}
              </strong>{" "}
              fontes no ar e <strong className="font-semibold text-tinta">{integer(novos)}</strong> {novos === 1 ? "novidade" : "novidades"} nas últimas 24 horas
            </>
          ))
        }
        controles={<Coletar radar={trabalho} variante="acao" />}
        className="w-full max-w-300"
      />
      <p role="status" className="sr-only">
        {trabalho.anuncio}
      </p>
      <div className="relative flex-1 area mesa:min-h-0">
        <Traco radar={trabalho} />
        <div className="relative h-full p-2 mesa:pt-0 area-rola mesa:overflow-y-auto">
          <div className="@container max-w-300 mesa:mt-2 rounded-folha bg-superficie p-4 shadow-contorno mesa:p-6">
            <div className={`${GRADE} sticky top-0 z-1 bg-superficie pt-2`}>
              <div className="@3xl:col-start-2">
                <Horas agora={agora} />
              </div>
            </div>
            <ul>
              {fontes.map((fonte) => (
                <Fonte key={fonte.id} fonte={fonte} agora={agora} local={local} />
              ))}
            </ul>
            <ul aria-hidden="true" className="flex flex-wrap gap-x-6 gap-y-2 border-t border-linha pt-4 text-meta text-tinta-3">
              <li className="flex items-center gap-2">
                <span className="h-6 w-0.75 rounded-pilula bg-ok" /> Veio inteira
              </li>
              <li className="flex items-center gap-2">
                <span className="h-3 w-0.75 rounded-pilula bg-alerta" /> Veio pela metade
              </li>
              <li className="flex items-center gap-2">
                <X size={16} className="text-erro" /> Falhou
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
