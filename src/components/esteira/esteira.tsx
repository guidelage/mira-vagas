"use client";

import { useRef, useState } from "react";
import type { Adjustable } from "@/lib/adjust/changes";
import { moveOpportunityAction } from "@/app/(app)/actions";
import { age, longDate, payRate } from "@/lib/format";
import { ANY_DATE, inPeriod, limits } from "@/lib/opportunities/period";
import { IN_PROGRESS, isStalled, nextStage, railOf, STAGES, type BoardItem, type BoardStage } from "@/lib/opportunities/stages";
import type { Archived } from "@/lib/opportunities/archive";
import type { ProfileSummary } from "@/lib/profiles/types";
import type { Radar } from "@/lib/radar";
import { filtrar, MenuDeFiltros } from "../affect/filtros";
import { Arquivadas, useArquivo } from "../arquivo";
import { botao } from "../botao";
import { DatasDoPeriodo, EscolherPeriodo } from "../escolha";
import { DarNota } from "../vagas/avisos";
import { FolhaOportunidade } from "../vagas/folha";
import { useVereditos } from "../vagas/vereditos";
import { GerarMaterial } from "../material/gerar";
import { Moldura } from "../moldura";
import { AjustarComIA } from "../perfis/ajustar";
import { useRadar } from "../radar";
import { Cartao } from "./cartao";
import { Gaveta } from "./gaveta";
import type { AlcaDaJanela } from "../janela";
import { Desfazer, EscolherEtapa, useMover } from "./mover";
import { ETAPAS, MOEDAS, resumoDosValores } from "./rotulos";
import { Trilho } from "./trilho";

type Filtro = "vagas" | "freelas" | "parada" | "semMaterial" | "semValor" | "BRL" | "USD" | "EUR";
const TRILHA = [
  { valor: "vagas", rotulo: "Vagas", grupo: "trilha" },
  { valor: "freelas", rotulo: "Freelas", grupo: "trilha" },
] as const;
const SITUACAO = [
  { valor: "parada", rotulo: "Paradas", grupo: "parada" },
  { valor: "semMaterial", rotulo: "Sem currículo ou proposta", grupo: "semMaterial" },
  { valor: "semValor", rotulo: "Sem valor informado", grupo: "semValor" },
] as const;

const TODAS = STAGES.map((valor) => ({ valor, nome: ETAPAS[valor].nome }));

/** Daqui até o envio, a decisão é o currículo ou a proposta. Depois, é a resposta do outro lado. */
const etapaDeMaterial = (etapa: BoardStage) => etapa === "found" || etapa === "triaged" || etapa === "material_ready";

/** No celular começa por onde a vez é da pessoa. */
const primeiraEtapa = (itens: readonly BoardItem[]) =>
  ([...IN_PROGRESS, "triaged"] as const).find((etapa) => itens.some(({ stage }) => stage === etapa)) ?? "found";

export function Esteira({
  itens: salvos,
  arquivadas,
  agora,
  perfil,
  aprende,
  radar,
  temIA,
}: {
  itens: BoardItem[];
  arquivadas: readonly Archived[];
  agora: string;
  perfil: ProfileSummary;
  aprende: Adjustable;
  radar: Radar;
  temIA: boolean;
}) {
  const trabalho = useRadar(perfil.id, radar);
  const { fora, arquivar, restaurar, avisos, recado } = useArquivo();
  const [ajustando, setAjustando] = useState(false);
  const { itens: todos, levar: mudar, naoMovida, movida, aoDesfazer, botaoDesfazer } = useMover<BoardItem, BoardStage>(salvos, moveOpportunityAction);
  const itens = todos.filter(({ id }) => !fora.has(id));
  const [filtros, setFiltros] = useState<Filtro[]>([]);
  const [periodo, setPeriodo] = useState(ANY_DATE);
  const [noCelular, setNoCelular] = useState<BoardStage>(() => primeiraEtapa(salvos));
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [abertaId, setAbertaId] = useState<string | null>(null);
  const gaveta = useRef<AlcaDaJanela>(null);
  const retorno = useVereditos();

  const casa: Record<Filtro, (item: BoardItem) => boolean> = {
    vagas: ({ track }) => track === "job",
    freelas: ({ track }) => track === "gig",
    parada: (item) => isStalled(item, agora),
    semMaterial: ({ stage }) => stage === "found" || stage === "triaged",
    semValor: ({ pay }) => pay === null,
    BRL: ({ pay }) => pay?.currency === "BRL",
    USD: ({ pay }) => pay?.currency === "USD",
    EUR: ({ pay }) => pay?.currency === "EUR",
  };
  // Só entra no menu o que separa alguma coisa: um perfil só de vagas não filtra por trilha, nem quem vê uma moeda só filtra por moeda.
  const moedas = MOEDAS.filter(({ valor }) => itens.some(casa[valor]));
  const opcoes = [...(perfil.focus === "both" ? TRILHA : []), ...SITUACAO, ...(moedas.length > 1 ? moedas : [])].map((opcao) => ({ ...opcao, total: itens.filter(casa[opcao.valor]).length }));
  const visiveis = filtrar(itens, opcoes, filtros, casa).filter(({ publishedAt }) => inPeriod(periodo, publishedAt, agora));
  const soFreelas = perfil.focus === "gig" || (filtros.includes("freelas") && !filtros.includes("vagas"));
  const aberta = itens.find(({ id }) => id === abertaId);
  const pego = itens.find(({ id }) => id === arrastando);

  /** A ficha sai deslizando, e só então some. */
  function fecharFicha() {
    if (gaveta.current) gaveta.current.fechar();
    else setAbertaId(null);
  }
  function levar(item: BoardItem, etapa: BoardStage) {
    fecharFicha();
    mudar(item, etapa);
  }
  function guardar(item: BoardItem) {
    // O cartão some já, e a ficha com ele: sem isto ela reabriria ao restaurar.
    setAbertaId(null);
    arquivar(item);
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
          itens.length + arquivadas.length > 0 && (
            <>
              <Arquivadas itens={arquivadas} agora={agora} aoRestaurar={restaurar} recado={recado} className="px-2! text-meta" />
              <DatasDoPeriodo periodo={periodo} aoMudar={setPeriodo} className="max-mesa:order-last max-mesa:w-full" />
              <EscolherPeriodo periodo={periodo} aoMudar={setPeriodo} />
              <MenuDeFiltros filtros={opcoes} ligados={filtros} aoMudar={setFiltros} />
            </>
          )
        }
      />

      <EscolherEtapa
        etapas={STAGES}
        atual={noCelular}
        contar={(etapa) => visiveis.filter(({ stage }) => stage === etapa).length}
        nomes={ETAPAS}
        aoMudar={setNoCelular}
      />

      <div className="relative area max-mesa:min-h-60 max-mesa:pt-2 mesa:min-h-0 flex-1 mesa:snap-x mesa:scroll-px-2 mesa:overflow-x-auto">
        <div className="mesa:grid mesa:h-full mesa:min-w-290 mesa:grid-cols-6 mesa:grid-rows-[auto_minmax(0,1fr)] mesa:gap-x-2 mesa:px-2 mesa:pb-2">
          {STAGES.map((etapa) => {
            const doTrilho = railOf(visiveis, etapa);
            return (
              <Trilho
                // Trocar o filtro recomeça a lista do topo.
                key={`${etapa}-${filtros.join()}-${Object.values(periodo).join()}`}
                etapa={etapa}
                {...ETAPAS[etapa]}
                itens={doTrilho}
                valores={resumoDosValores(doTrilho, perfil.cutoff, soFreelas)}
                filtrado={filtros.length > 0 || limits(periodo)}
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
                    aoArquivar={() => guardar(item)}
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
        outros={avisos}
      />

      {aberta && (
        <Gaveta ref={gaveta} aoFechar={() => setAbertaId(null)}>
          <FolhaOportunidade
            key={aberta.id}
            aprende={{ ...aprende, id: perfil.id }}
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
                  className={botao("acao", "max-mesa:h-12 max-mesa:flex-1 max-mesa:px-3!")}
                >
                  Mover para {ETAPAS[seguinte].nome}
                </button>
              ) : (
                <span className="text-tinta-2">Fechada</span>
              )
            }
            aoArquivar={() => guardar(aberta)}
            aoPedirAjuste={() => setAjustando(true)}
            {...retorno(aberta)}
          />
        </Gaveta>
      )}
      {ajustando && <AjustarComIA perfilId={perfil.id} perfil={aprende} temIA={temIA} aoFechar={() => setAjustando(false)} />}
    </div>
  );
}
