"use client";

import { Archive, ArrowLeft, ExternalLink, ThumbsDown, ThumbsUp, TriangleAlert, X } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode, type Ref } from "react";
import { age, clock, cost, dayAndMonth, integer, money } from "@/lib/format";
import { materialHref } from "@/lib/materials/types";
import type { LearningProfile } from "@/lib/profiles/learned";
import type { FeedbackReason, Opportunity, PayPeriod, PendingReview, Verdict } from "@/lib/opportunities/types";
import { botao } from "../botao";
import { useFecharJanela } from "../janela";
import { MOTIVOS } from "../perfis/rotulos";
import { Aprender } from "./aprender";
import { Prova } from "./prova";

const VALOR: Record<PayPeriod, string> = {
  hour: "Valor por hora",
  month: "Salário mensal",
  year: "Salário anual",
  total: "Valor total",
};

const SECAO = "mt-8 text-secao";

/**
 * Coluna da direita na mesa; no celular cobre a lista inteira. A lista continua
 * montada por baixo, por isso a rolagem dela não se perde. Na Esteira é o miolo
 * da gaveta, que já cuida de onde ela fica.
 */
export function Estrutura({
  gaveta = false,
  lista = "Vagas",
  aberta,
  aoVoltar,
  refVoltar,
  titulo,
  subtitulo,
  children,
  barra,
}: Omit<Comum, "agora"> & {
  /** Para onde a seta volta, no celular. */
  lista?: string;
  titulo: string;
  subtitulo: string;
  children: ReactNode;
  barra: ReactNode;
}) {
  const fechar = useFecharJanela(aoVoltar);
  const margem = gaveta ? "px-4 mesa:px-6" : "px-4 larga:px-8 mesa:px-6";
  return (
    <article
      aria-labelledby="titulo-folha"
      data-folha={aberta ? "aberta" : "fechada"}
      className={`flex min-h-0 flex-col ${gaveta ? "h-full" : "folha-movel painel max-mesa:bg-superficie max-mesa:fixed max-mesa:inset-0 max-mesa:z-30"}`}
    >
      <button
        ref={refVoltar}
        type="button"
        onClick={gaveta ? fechar : aoVoltar}
        className={`flex h-12 flex-none items-center gap-2 font-semibold text-acao -outline-offset-2 ${margem} ${gaveta ? "" : "mesa:hidden"}`}
      >
        {gaveta ? <X size={20} /> : <ArrowLeft size={20} />}
        {gaveta ? "Fechar" : lista}
      </button>
      <div className={`relative min-h-0 flex-1 overflow-y-auto overscroll-contain pt-4 pb-8 mesa:pt-6 ${margem} ${gaveta ? "" : "larga:pt-8"}`}>
        <h2 id="titulo-folha" className={`text-nota wrap-anywhere ${gaveta ? "" : "larga:text-folha"}`}>
          {titulo}
        </h2>
        <p className="mt-1 text-tinta-2 wrap-anywhere">{subtitulo}</p>
        {children}
      </div>
      <div className={`flex-none border-t border-linha pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] ${margem}`}>
        {barra}
      </div>
    </article>
  );
}

export interface Comum {
  gaveta?: boolean;
  aberta: boolean;
  aoVoltar: () => void;
  refVoltar?: Ref<HTMLButtonElement>;
  agora: string;
}

export function Dado({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-meta text-tinta-3">{rotulo}</dt>
      <dd className="font-semibold wrap-anywhere">{children}</dd>
    </div>
  );
}

export function FolhaOportunidade({
  item,
  veredito,
  votoPerdido,
  aoJulgar,
  aprende,
  aoArquivar,
  aoPedirAjuste,
  agora,
  acao,
  etapa,
  darNota,
  ...estrutura
}: Comum & {
  /** O botão cheio: a decisão desta etapa. */
  acao: ReactNode;
  etapa?: string;
  /** O botão que avalia só este, enquanto ele não tem nota. */
  darNota?: ReactNode;
  item: Opportunity;
  /** O perfil, com as regras que os votos já criaram. */
  aprende: LearningProfile & { id: string };
  /** Guardar sem votar. */
  aoArquivar: () => void;
  /** Abre o Ajustar com IA. O painel é da tela, e não daqui: o ajuste pode tirar este anúncio da lista. */
  aoPedirAjuste: () => void;
  veredito: Verdict | null;
  votoPerdido: boolean;
  aoJulgar: (veredito: Verdict | null) => void;
}) {
  const vaga = item.track === "job";
  const [julgouAgora, setJulgouAgora] = useState(false);
  const motivo = veredito?.vote === "down" ? veredito.reason : null;
  const pedeMotivo = veredito?.vote === "down" && veredito.reason === null;

  const voto = (vote: "up" | "down", rotulo: string, Icone: typeof ThumbsUp) => {
    const marcado = veredito?.vote === vote;
    return (
      <button
        type="button"
        aria-label={rotulo}
        title={rotulo}
        aria-pressed={marcado}
        onClick={() => aoJulgar(marcado ? null : vote === "up" ? { vote } : { vote, reason: null })}
        className={botao(
          "linha",
          "w-10 px-0! aria-pressed:border-acao aria-pressed:bg-acao-suave aria-pressed:text-acao max-mesa:h-12 max-mesa:w-11",
        )}
      >
        <Icone size={16} />
      </button>
    );
  };

  return (
    <Estrutura
      {...estrutura}
      titulo={item.title}
      subtitulo={`${item.company ?? (vaga ? "Empresa não informada" : "Anunciante não informado")}, ${item.location}`}
      barra={
        <>
          {pedeMotivo && (
            <fieldset className="pt-2 pb-4">
              <legend className="mb-2 text-meta font-semibold text-tinta-2">O que não serviu?</legend>
              <div className="flex flex-wrap gap-2">
                {(Object.keys(MOTIVOS) as FeedbackReason[]).map((reason) => (
                  <button
                    key={reason}
                    type="button"
                    onClick={() => {
                      setJulgouAgora(true);
                      aoJulgar({ vote: "down", reason });
                    }}
                    className={botao("linha", "font-normal!")}
                  >
                    {MOTIVOS[reason]}
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          <p role="status" className="text-meta text-tinta-2 not-empty:pt-2 not-empty:pb-4 mesa:not-empty:pt-0">
            {votoPerdido && <span className="text-erro">Seu retorno não foi salvo. Tente de novo.</span>}
          </p>
          <Aprender key={motivo ?? "sem"} item={item} motivo={motivo} perfil={aprende} agoraMesmo={julgouAgora} />
          {veredito?.vote === "down" && (
            <button type="button" onClick={aoPedirAjuste} className={botao("fantasma", "-mt-4 mb-2 -ml-3 text-meta text-acao!")}>
              Pedir à IA para ajustar o filtro
            </button>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {acao}
            {item.url && (
              <a
                href={item.url}
                target="_blank"
                rel="noreferrer"
                title={vaga ? "Abrir vaga" : "Abrir freela"}
                className={botao("linha", `max-mesa:h-12 ${estrutura.gaveta ? "w-10 px-0! max-mesa:w-11" : "max-larga:w-11 max-larga:px-0! max-mesa:w-11"}`)}
              >
                <ExternalLink size={16} />
                <span className={estrutura.gaveta ? "sr-only" : "max-larga:sr-only"}>{vaga ? "Abrir vaga" : "Abrir freela"}</span>
              </a>
            )}
            <button
              type="button"
              title="Arquivar"
              onClick={aoArquivar}
              className={botao("linha", `max-mesa:h-12 ${estrutura.gaveta ? "w-10 px-0! max-mesa:w-11" : "max-larga:w-11 max-larga:px-0! max-mesa:w-11"}`)}
            >
              <Archive size={16} />
              <span className={estrutura.gaveta ? "sr-only" : "max-larga:sr-only"}>Arquivar</span>
            </button>
            <span className="flex gap-2 mesa:ml-auto">
              {voto("up", "Boa recomendação", ThumbsUp)}
              {voto("down", "Má recomendação", ThumbsDown)}
            </span>
          </div>
        </>
      }
    >
      <dl className="mt-6 grid grid-cols-2 gap-4 border-y border-linha py-4 mesa:grid-cols-[repeat(auto-fit,minmax(7.5rem,1fr))]">
        {etapa && <Dado rotulo="Etapa">{etapa}</Dado>}
        <Dado rotulo={item.pay ? VALOR[item.pay.period] : vaga ? "Salário" : "Valor"}>{item.pay ? money(item.pay) : "sem valor"}</Dado>
        <Dado rotulo={vaga ? "Regime" : "Formato"}>{item.engagement}</Dado>
        <Dado rotulo={vaga ? "Publicada" : "Publicado"}>
          {age(item.publishedAt, agora)}, {item.source}
        </Dado>
        <Dado rotulo={vaga ? "Inscrição" : "Prazo"}>{item.deadline ? `até ${dayAndMonth(item.deadline)}` : "sem prazo"}</Dado>
      </dl>

      <h3 className={SECAO}>{item.score === null ? "Ainda sem nota" : `Por que ${item.score}`}</h3>
      {item.score === null && darNota && <div className="mt-2 mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">{darNota}</div>}
      {item.evidence.length > 0 ? (
        <Prova itens={item.evidence} coluna={vaga ? "O que a vaga pede" : "O que o freela pede"} />
      ) : (
        <p className="mt-2 max-w-[66ch] text-tinta-2 wrap-anywhere">
          {item.score === null ? (item.excerpt ?? "A fonte só mostra o título. O texto está no anúncio.") : "O anúncio não lista requisitos."}
        </p>
      )}

      {item.redFlags.length > 0 && (
        <>
          <h3 className={SECAO}>Sinais de alerta</h3>
          <ul className="mt-2 grid gap-2">
            {item.redFlags.map((sinal) => (
              <li key={sinal} className="flex gap-4">
                <TriangleAlert size={16} className="mt-0.75 text-alerta" />
                {sinal}
              </li>
            ))}
          </ul>
        </>
      )}

      <p className="mt-6 text-meta text-tinta-3">
        {item.triage
          ? `Triada às ${clock(item.triage.at)} por ${item.triage.model}${item.triage.fallback ? ", como reserva" : ""}. ${integer(item.triage.tokens)} tokens, ${cost(item.triage.costUSD)}.`
          : item.score === null
            ? "A triagem ainda não rodou para este anúncio."
            : "O registro desta triagem saiu do histórico de chamadas. A nota continua valendo."}
      </p>
    </Estrutura>
  );
}

export function FolhaRascunho({ item, agora, ...estrutura }: Comum & { item: PendingReview }) {
  return (
    <Estrutura
      {...estrutura}
      titulo={item.title}
      subtitulo={`${item.status}, ${age(item.updatedAt, agora)}`}
      barra={
        <Link href={materialHref(item.opportunityId, item.kind)} className={botao("acao", "max-mesa:h-12 max-mesa:w-full")}>
          Revisar {item.kind === "resume" ? "currículo" : "proposta"}
        </Link>
      }
    >
      <h3 className={SECAO}>Frases do rascunho</h3>
      <Prova itens={item.sentences} coluna="Frase" />
    </Estrutura>
  );
}
