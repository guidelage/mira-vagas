"use client";

import { useState } from "react";
import { saveCutoffAction } from "@/app/(app)/actions";
import { longDate } from "@/lib/format";
import { aboveCutoff, highestScore, unscored } from "@/lib/opportunities/select";
import type { Today, Track } from "@/lib/opportunities/types";
import type { ProfileSummary } from "@/lib/profiles/types";
import type { Radar } from "@/lib/radar";
import { Divisa } from "../affect/divisa";
import { LinhasEsperando } from "../affect/esqueleto";
import { botao } from "../botao";
import { GerarMaterial } from "../material/gerar";
import { Moldura } from "../moldura";
import { Coletar, Traco, useRadar } from "../radar";
import { Regua } from "../regua";
import { Segmentado } from "../segmentado";
import { DarNota, FaltaLocal, FaltaNota } from "./avisos";
import { casaBusca, filtrando, Filtros, naRegiao, passa, SEM_FILTRO, type Filtro } from "./filtros";
import { FolhaOportunidade, FolhaRascunho } from "./folha";
import { Lista } from "./lista";
import { useCorte, useFocoDaFolha, useItemAberto } from "./mesa-comum";
import { useVereditos } from "./vereditos";

type Trilha = "all" | Track;

const TRILHAS = [
  { valor: "all", rotulo: "Tudo" },
  { valor: "job", rotulo: "Vagas" },
  { valor: "gig", rotulo: "Freelas" },
] as const;

/** O que aparece, e quanto ficou de fora só por causa da região. */
function filtrar(hoje: Today, trilha: Trilha, filtro: Filtro) {
  const da = <T extends { track: Track }>(itens: T[]) => itens.filter((item) => trilha === "all" || item.track === trilha);
  const servem = da(hoje.opportunities).filter((item) => passa(filtro, item));
  const oportunidades = servem.filter((item) => naRegiao(filtro.regiao, item));
  // Rascunho espera a pessoa em qualquer região. Fonte e nota são perguntas sobre anúncio.
  const pendentes = filtro.fonte || filtro.nota !== "all" ? [] : da(hoje.pending).filter(({ title }) => casaBusca(filtro.busca, title));
  return { oportunidades, pendentes, fora: filtro.regiao === "mine" ? servem.length - oportunidades.length : 0 };
}

/** O que a folha mostra antes de a pessoa escolher: a melhor nota do dia. */
function primeiro(hoje: Today, trilha: Trilha, filtro: Filtro): string | null {
  const { oportunidades, pendentes } = filtrar(hoje, trilha, filtro);
  return (aboveCutoff(oportunidades, 0)[0] ?? pendentes[0] ?? oportunidades[0])?.id ?? null;
}

export function Mesa({
  hoje,
  agora,
  perfil,
  radar,
  temIA,
}: {
  hoje: Today;
  agora: string;
  perfil: ProfileSummary;
  radar: Radar;
  /** Há modelo escolhido para dar nota. */
  temIA: boolean;
}) {
  const { corte, aviso, mover: moverCorte, salvar: salvarCorte, baixar: baixarCorte, limparAviso } = useCorte(perfil.cutoff, (valor) => saveCutoffAction(perfil.id, valor));
  const [trilha, setTrilha] = useState<Trilha>("all");
  const [filtro, setFiltro] = useState(SEM_FILTRO);
  const [padrao, setPadrao] = useState(() => primeiro(hoje, "all", SEM_FILTRO));
  const retorno = useVereditos();
  const trabalho = useRadar(perfil.id, radar);
  const { oportunidades, pendentes, fora } = filtrar(hoje, trilha, filtro);
  // A mesma conta da triagem: o que está fora do alcance não entra na rodada, com ou sem filtro na tela.
  const semNotaAoTodo = unscored(hoje.opportunities.filter(({ reach }) => reach !== "away")).length;
  const acima = aboveCutoff(oportunidades, corte);
  const semNota = unscored(oportunidades);
  const maior = highestScore(oportunidades);

  const { pedidoId, abrir, fechar, voltar } = useItemAberto();
  const buscar = (id: string | null) => ({
    oportunidade: hoje.opportunities.find((item) => item.id === id),
    rascunho: hoje.pending.find((item) => item.id === id),
  });
  const pedido = buscar(pedidoId);
  const aberta = Boolean(pedido.oportunidade ?? pedido.rascunho);
  const botaoVoltar = useFocoDaFolha(aberta, pedidoId);
  // A primeira coleta enche uma mesa vazia, e salvar o local tira itens da lista: a folha vai para
  // o que está nela e fica nele. Com a lista vazia, continua onde estava.
  const naLista = [...oportunidades, ...pendentes].some(({ id }) => id === padrao);
  const novoPadrao = naLista ? padrao : (primeiro(hoje, trilha, filtro) ?? padrao);
  if (novoPadrao !== padrao) setPadrao(novoPadrao);
  const { oportunidade, rascunho } = aberta ? pedido : buscar(novoPadrao);
  const ativo = (oportunidade ?? rascunho)?.id ?? null;

  /** A folha só muda se o que estava aberto saiu da lista. */
  function mostrar(proxima: Trilha, novo: Filtro) {
    setTrilha(proxima);
    setFiltro(novo);
    limparAviso();
    const { oportunidades: novas, pendentes: novos } = filtrar(hoje, proxima, novo);
    if (novas.length + novos.length === 0 || [...novas, ...novos].some((item) => item.id === ativo)) return;
    setPadrao(primeiro(hoje, proxima, novo));
    fechar();
  }
  const mudarFiltro = (mudanca: Partial<Filtro>) => mostrar(trilha, { ...filtro, ...mudanca });

  const botaoColetar = <Coletar radar={trabalho} variante="linha" />;
  const nadaPassou = oportunidades.length === 0 && hoje.opportunities.length > 0;
  const vazio = nadaPassou ? (
    <div className="grid justify-items-start gap-4 px-2 py-8 mesa:px-4">
      <p className="text-tinta-2">{filtrando(filtro) || trilha !== "all" ? "Nada com estes filtros." : "Nada do que chegou está ao seu alcance."}</p>
      {(filtrando(filtro) || trilha !== "all") && (
        <button type="button" onClick={() => mostrar("all", SEM_FILTRO)} className={botao("linha")}>
          Limpar filtros
        </button>
      )}
    </div>
  ) : maior === null && semNota.length === 0 ? (
      trabalho.fase === "collecting" ? (
        <LinhasEsperando />
      ) : (
        <div className="px-2 py-8 mesa:px-4">
          <p className="text-tinta-2">As oportunidades da próxima coleta aparecem aqui, da maior nota para a menor.</p>
          <div className="mt-4">{botaoColetar}</div>
        </div>
      )
    ) : acima.length === 0 && maior !== null ? (
      <div className="grid justify-items-start gap-4 px-2 py-8 mesa:px-4">
        <p className="text-tinta-2">
          Nada chegou a {corte}. A maior nota de hoje é {maior}.
        </p>
        <button
          type="button"
          onClick={() => baixarCorte(maior, aboveCutoff(oportunidades, maior)[0]?.id)}
          className={botao("linha")}
        >
          Baixar o corte para {maior}
        </button>
      </div>
    ) : null;

  const folha = { aberta, aoVoltar: voltar, refVoltar: botaoVoltar, agora };

  return (
    <div className="flex flex-1 flex-col mesa:h-full">
      <Moldura
        contexto={`${perfil.name}, ${longDate(agora)}${perfil.sample ? ". Dados de exemplo." : ""}`}
        titulo="Vagas"
        resumoVivo
        resumo={
          aviso || trabalho.texto || (
            <>
              <strong className="font-semibold text-tinta">{acima.length}</strong> acima do corte
              {pendentes.length > 0 && (
                <>
                  {" e "}
                  <strong className="font-semibold text-tinta">{pendentes.length}</strong>
                  {pendentes.length === 1 ? " rascunho esperando você" : " rascunhos esperando você"}
                </>
              )}
            </>
          )
        }
        controles={
          <>
            {perfil.focus === "both" && (
              <Segmentado
                nome="trilha"
                legenda="O que mostrar"
                opcoes={TRILHAS}
                valor={trilha}
                aoMudar={(proxima) => mostrar(proxima, filtro)}
                className="max-mesa:flex-1 mesa:*:min-w-22"
              />
            )}
            {botaoColetar}
          </>
        }
      />
      <p role="status" className="sr-only">
        {aviso || trabalho.anuncio}
      </p>
      <Regua
        itens={oportunidades}
        corte={corte}
        selecionada={oportunidade?.score ?? null}
        acima={acima.length}
        aoMover={moverCorte}
        aoSoltar={() => salvarCorte()}
      />
      <div className={`relative mt-4 area area-dupla mesa:grid mesa:min-h-0 flex-1 ${oportunidade || rascunho ? "area-vagas" : "grid-cols-[minmax(0,1fr)]"}`}>
        <Traco radar={trabalho} />
        <div className={`relative mesa:overflow-y-auto mesa:rounded-folha ${aberta ? "atras-da-folha" : ""}`}>
          {hoje.opportunities.length > 0 && <Filtros hoje={hoje} filtro={filtro} aoMudar={mudarFiltro} />}
          {perfil.focus !== "gig" && hoje.opportunities.length > 0 && <FaltaLocal perfilId={perfil.id} place={hoje.place} />}
          <FaltaNota total={semNotaAoTodo} radar={radar} trabalho={trabalho} temIA={temIA} />
          <Lista
            pendentes={pendentes}
            acima={acima}
            semNota={semNota}
            ativo={ativo}
            agora={agora}
            aoAbrir={abrir}
            vazio={vazio}
          />
          {fora > 0 && (
            <p className="flex flex-wrap items-center gap-x-2 px-4 py-2 text-meta text-tinta-2">
              {fora === 1 ? "1 fora do que o perfil aceita" : `${fora} fora do que o perfil aceita`}
              <button type="button" onClick={() => mudarFiltro({ regiao: "all" })} className={botao("fantasma", "text-meta text-acao!")}>
                Mostrar
              </button>
            </p>
          )}
        </div>
        {(oportunidade ?? rascunho) && <Divisa nome="vagas" />}
        {oportunidade && (
          <FolhaOportunidade
            key={oportunidade.id}
            {...folha}
            item={oportunidade}
            acao={<GerarMaterial item={oportunidade} />}
            darNota={<DarNota id={oportunidade.id} radar={radar} trabalho={trabalho} temIA={temIA} />}
            {...retorno(oportunidade)}
          />
        )}
        {rascunho && <FolhaRascunho key={rascunho.id} {...folha} item={rascunho} />}
      </div>
    </div>
  );
}
