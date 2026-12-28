"use client";

import { useRef, useState } from "react";
import { moveOpportunityAction } from "@/app/(app)/actions";
import { age, longDate, payRate } from "@/lib/format";
import { IN_PROGRESS, isStalled, nextStage, railOf, STAGES, totals, type BoardItem, type BoardStage } from "@/lib/opportunities/stages";
import type { Currency, Track } from "@/lib/opportunities/types";
import type { ProfileSummary } from "@/lib/profiles/types";
import type { Radar } from "@/lib/radar";
import { botao } from "../botao";
import { DarNota } from "../hoje/avisos";
import { FolhaOportunidade } from "../hoje/folha";
import { useVereditos } from "../hoje/vereditos";
import { GerarMaterial } from "../material/gerar";
import { Moldura } from "../moldura";
import { useRadar } from "../radar";
import { Segmentado } from "../segmentado";
import { Cartao } from "./cartao";
import { Gaveta } from "./gaveta";
import type { AlcaDaJanela } from "../janela";
import { Desfazer, EscolherEtapa, useMover } from "./mover";
import { ETAPAS, MOEDAS } from "./rotulos";
import { Trilho } from "./trilho";

const TRILHAS = [
  { valor: "all", rotulo: "Tudo" },
  { valor: "job", rotulo: "Vagas" },
  { valor: "gig", rotulo: "Freelas" },
] as const;

const TODAS = STAGES.map((valor) => ({ valor, nome: ETAPAS[valor].nome }));

/** Daqui até o envio, a decisão é o material. Depois, é a resposta do outro lado. */
const etapaDeMaterial = (etapa: BoardStage) => etapa === "found" || etapa === "triaged" || etapa === "material_ready";

/** No celular começa por onde a vez é da pessoa. */
const primeiraEtapa = (itens: readonly BoardItem[]) =>
  ([...IN_PROGRESS, "triaged"] as const).find((etapa) => itens.some(({ stage }) => stage === etapa)) ?? "found";

export function Esteira({
  itens: salvos,
  agora,
  perfil,
  radar,
  temIA,
}: {
  itens: BoardItem[];
  agora: string;
  perfil: ProfileSummary;
  radar: Radar;
  temIA: boolean;
}) {
  const trabalho = useRadar(perfil.id, radar);
  const { itens, levar: mudar, naoMovida, movida, aoDesfazer, botaoDesfazer } = useMover<BoardItem, BoardStage>(salvos, moveOpportunityAction);
  const [trilha, setTrilha] = useState<"all" | Track>("all");
  const [moeda, setMoeda] = useState<"all" | Currency>("all");
  const [noCelular, setNoCelular] = useState<BoardStage>(() => primeiraEtapa(salvos));
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [abertaId, setAbertaId] = useState<string | null>(null);
  const gaveta = useRef<AlcaDaJanela>(null);
  const retorno = useVereditos();

  // Quem procura só vaga quase sempre vê uma moeda só, e aí não há o que filtrar.
  const variasMoedas = new Set(itens.flatMap(({ pay }) => pay?.currency ?? [])).size > 1;
  const visiveis = itens.filter(
    ({ track, pay }) => (trilha === "all" || track === trilha) && (moeda === "all" || pay?.currency === moeda),
  );
  const aberta = itens.find(({ id }) => id === abertaId);
  const pego = itens.find(({ id }) => id === arrastando);

  function levar(item: BoardItem, etapa: BoardStage) {
    // A ficha sai deslizando, e só então some.
    if (gaveta.current) gaveta.current.fechar();
    else setAbertaId(null);
    mudar(item, etapa);
  }

  const andamento = itens.filter(({ stage }) => IN_PROGRESS.includes(stage));
  const maisParada = andamento.toSorted((a, b) => Date.parse(a.since) - Date.parse(b.since))[0];
  const decidir = itens.length - andamento.length - railOf(itens, "closed").length;
  const seguinte = aberta && nextStage(aberta.stage);

  return (
    <div className="flex flex-1 flex-col mesa:h-full">
      <Moldura
        contexto={`${perfil.name}, ${longDate(agora)}${perfil.sample ? ". Dados de exemplo." : ""}`}
        titulo="Esteira"
        resumo={
          maisParada ? (
            <>
              <strong className="font-semibold text-tinta">{andamento.length}</strong> em andamento. A mais parada está em{" "}
              {ETAPAS[maisParada.stage].nome} {age(maisParada.since, agora)}
            </>
          ) : decidir > 0 ? (
            <>
              Nada em andamento e <strong className="font-semibold text-tinta">{decidir}</strong> para decidir
            </>
          ) : (
            "Nada em andamento ainda"
          )
        }
        controles={
          <div className="flex w-full flex-col items-end gap-2 larga:flex-row">
            {perfil.focus === "both" && (
              <Segmentado
                nome="trilha"
                legenda="O que mostrar"
                opcoes={TRILHAS}
                valor={trilha}
                aoMudar={setTrilha}
                className="max-mesa:w-full mesa:*:min-w-18"
              />
            )}
            {(perfil.focus !== "job" || variasMoedas) && (
              <Segmentado
                nome="moeda"
                legenda="Moeda"
                opcoes={MOEDAS}
                valor={moeda}
                aoMudar={setMoeda}
                className="max-mesa:w-full mesa:*:min-w-14"
              />
            )}
          </div>
        }
      />

      <EscolherEtapa
        etapas={STAGES}
        atual={noCelular}
        contar={(etapa) => visiveis.filter(({ stage }) => stage === etapa).length}
        nomes={ETAPAS}
        aoMudar={setNoCelular}
      />

      <div className="relative border-t border-linha bg-superficie max-mesa:min-h-60 mesa:min-h-0 flex-1 mesa:overflow-x-auto">
        <div className="mesa:grid mesa:h-full mesa:min-w-300 mesa:grid-cols-6 mesa:grid-rows-[auto_minmax(0,1fr)] mesa:px-6">
          {STAGES.map((etapa) => {
            const doTrilho = railOf(visiveis, etapa);
            return (
              <Trilho
                // Trocar o filtro recomeça a lista do topo.
                key={`${etapa}-${trilha}-${moeda}`}
                etapa={etapa}
                {...ETAPAS[etapa]}
                itens={doTrilho}
                totais={totals(doTrilho)}
                filtrado={trilha !== "all" || moeda !== "all"}
                noCelular={etapa === noCelular}
                recebe={pego !== undefined && pego.stage !== etapa}
                aoSoltar={() => pego && levar(pego, etapa)}
              >
                {(item) => (
                  <Cartao
                    key={item.id}
                    id={item.id}
                    titulo={item.title}
                    detalhe={item.company ?? (item.track === "gig" ? "Freela" : "Empresa não informada")}
                    valor={item.pay && payRate(item.pay)}
                    nota={item.score}
                    tempo={age(item.since, agora)}
                    parada={isStalled(item, agora)}
                    etapa={item.stage}
                    etapas={TODAS}
                    seguinte={nextStage(item.stage)}
                    arrastado={item.id === arrastando}
                    naoMovido={item.id === naoMovida}
                    aoAbrir={() => setAbertaId(item.id)}
                    aoMover={(destino) => levar(item, destino)}
                    aoArrastar={(pegou) => setArrastando(pegou ? item.id : null)}
                  />
                )}
              </Trilho>
            );
          })}
        </div>
      </div>

      <Desfazer
        ref={botaoDesfazer}
        texto={movida && `${movida.item.title} ${movida.desfeita ? "voltou" : "foi"} para ${ETAPAS[movida.para].nome}`}
        desfeita={movida?.desfeita ?? false}
        aoDesfazer={aoDesfazer}
      />

      {aberta && (
        <Gaveta ref={gaveta} aoFechar={() => setAbertaId(null)}>
          <FolhaOportunidade
            gaveta
            aberta
            aoVoltar={() => setAbertaId(null)}
            agora={agora}
            item={aberta}
            darNota={<DarNota id={aberta.id} radar={radar} trabalho={trabalho} temIA={temIA} />}
            etapa={`${ETAPAS[aberta.stage].nome}, ${age(aberta.since, agora)}`}
            acao={
              etapaDeMaterial(aberta.stage) ? (
                <GerarMaterial item={aberta} />
              ) : seguinte ? (
                <button
                  type="button"
                  onClick={() => levar(aberta, seguinte)}
                  className={botao("acao", "max-mesa:h-12 max-mesa:flex-1")}
                >
                  Mover para {ETAPAS[seguinte].nome}
                </button>
              ) : (
                <span className="text-tinta-2">Fechada</span>
              )
            }
            {...retorno(aberta)}
          />
        </Gaveta>
      )}
    </div>
  );
}
