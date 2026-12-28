import { BriefcaseBusiness, CircleDashed, Clock, FileText, FileUp, Mail, Plus, TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { SourcesStatus } from "@/lib/collectors/status";
import type { Rate } from "@/lib/evals/calibration";
import { age, integer, longDate, payRate, percent } from "@/lib/format";
import { SHOWN, type Waiting } from "@/lib/home";
import { materialHref } from "@/lib/materials/types";
import { isStalled, STAGES, type BoardItem } from "@/lib/opportunities/stages";
import type { ProfileSummary } from "@/lib/profiles/types";
import type { Radar } from "@/lib/radar";
import { CaixaDeDecisoes, type Decisao } from "../affect/decisoes";
import { Numero } from "../affect/numero";
import { Passos, type Passo } from "../affect/passos";
import { botao } from "../botao";
import { FaixaDeValor } from "../esteira/faixa";
import { ETAPAS, resumoDosValores } from "../esteira/rotulos";
import { Moldura } from "../moldura";
import { Cabecalho } from "./cabecalho";

const vezes = (total: number, um: string, varios: string) => `${integer(total)} ${total === 1 ? um : varios}`;

function Painel({ titulo, link, children }: { titulo: string; link?: { href: string; rotulo: string }; children: ReactNode }) {
  return (
    <section aria-label={titulo} className="@container rounded-folha bg-superficie p-4 shadow-contorno mesa:p-6">
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <h2 className="text-secao">{titulo}</h2>
        {link && (
          <Link href={link.href} className="flex-none text-meta text-acao underline underline-offset-3 pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center">
            {link.rotulo}
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

/** As seis etapas em uma faixa só: quantas em cada uma, quanto costumam pagar e, na barra, a parte de cada uma no todo. */
function Funil({ itens, perfil, agora }: { itens: readonly BoardItem[]; perfil: ProfileSummary; agora: string }) {
  const porEtapa = STAGES.map((etapa) => ({ etapa, nela: itens.filter(({ stage }) => stage === etapa) }));
  const maior = Math.max(1, ...porEtapa.map(({ nela }) => nela.length));
  return (
    <section aria-label="Esteira" className="rounded-folha bg-superficie p-2 shadow-contorno">
      <ol className="grid mesa:grid-cols-6">
        {porEtapa.map(({ etapa, nela }) => {
          const valores = resumoDosValores(nela, perfil.cutoff, perfil.focus === "gig");
          const paradas = nela.filter((item) => isStalled(item, agora)).length;
          return (
            <li key={etapa} className="min-w-0 border-linha max-mesa:not-first:border-t mesa:not-first:border-l">
              <Link href="/esteira" className="grid h-full grid-cols-[minmax(0,1fr)] content-start rounded-segmento p-2 transition-[background-color] duration-120 hover:bg-acao-suave max-mesa:grid-cols-[minmax(0,1fr)_auto] max-mesa:items-center max-mesa:gap-x-4 larga:p-4">
                {/* No tablet um dos nomes ocupa duas linhas: todos reservam as duas, e os números ficam na mesma altura. */}
                <span className="text-meta text-tinta-2 mesa:min-h-[2lh] larga:min-h-0">{ETAPAS[etapa].nome}</span>
                <span className="text-folha max-mesa:row-span-2 max-mesa:text-nota mesa:mt-1">
                  <Numero>{integer(nela.length)}</Numero>
                </span>
                <span aria-hidden="true" className="mt-3 h-1 overflow-hidden rounded-pilula bg-rebaixo max-mesa:hidden">
                  <span className="block h-full rounded-pilula bg-tinta" style={{ width: `${(nela.length / maior) * 100}%` }} />
                </span>
                <span className="text-meta text-tinta-3 mesa:mt-3">
                  {valores.slice(0, 2).map((texto) => (
                    <span key={texto} className="block max-mesa:not-first:hidden">
                      <FaixaDeValor texto={texto} />
                    </span>
                  ))}
                </span>
                {paradas > 0 && (
                  <span className="mt-1 flex items-center gap-1 text-meta text-alerta max-mesa:hidden">
                    <Clock size={16} aria-hidden="true" />
                    {vezes(paradas, "parada", "paradas")}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function abrir(href: string, rotulo: string, nome: string) {
  return (
    <Link href={href} className={botao("linha")}>
      {rotulo}
      <span className="sr-only">: {nome}</span>
    </Link>
  );
}

/** O que só anda com a pessoa. Os fatos vêm primeiro: sem eles, nenhum rascunho tem prova. */
function paraConferir({ drafts, facts }: Waiting, perfil: ProfileSummary, agora: string): Decisao[] {
  return [
    ...(facts > 0
      ? [{
          id: "fatos",
          Icone: CircleDashed,
          urgente: true,
          titulo: vezes(facts, "fato para confirmar", "fatos para confirmar"),
          motivo: "Vieram do currículo. Só o que você confirma entra no currículo e na proposta.",
          acao: abrir(`/perfis/${perfil.id}#banco-de-fatos`, "Conferir", "fatos do currículo"),
        }]
      : []),
    ...drafts.slice(0, SHOWN).map(({ id, kind, opportunityId, title, status, updatedAt }) => ({
      id,
      Icone: kind === "proposal" ? Mail : FileText,
      urgente: true,
      titulo: title,
      motivo: status,
      quando: age(updatedAt, agora),
      acao: abrir(materialHref(opportunityId, kind), "Conferir", title),
    })),
  ];
}

const paraAbrir = ({ best }: Waiting, agora: string): Decisao[] =>
  best.slice(0, SHOWN).map(({ id, title, score, company, track, pay, source, publishedAt }) => ({
    id,
    Icone: BriefcaseBusiness,
    titulo: title,
    motivo: (
      <>
        <strong className="font-semibold text-tinta">Nota {score}</strong>
        {`, ${company ?? (track === "gig" ? "freela" : "empresa não informada")}, ${pay ? payRate(pay) : "sem valor"}, ${source}`}
      </>
    ),
    quando: age(publishedAt, agora),
    acao: abrir(`/vagas?item=${id}`, "Abrir", title),
  }));

function Grupo({ titulo, decisoes }: { titulo: string; decisoes: readonly Decisao[] }) {
  if (decisoes.length === 0) return null;
  return (
    <div className="not-first:mt-6">
      <h3 className="mb-3 text-meta font-semibold text-tinta-2">{titulo}</h3>
      <CaixaDeDecisoes rotulo={titulo} decisoes={decisoes} />
    </div>
  );
}

function Medida({ nome, valor, href, link, children }: { nome: string; valor: ReactNode; href: string; link: string; children: ReactNode }) {
  return (
    <div className="border-linha py-4 not-first:border-t first:pt-0 last:pb-0">
      <h3 className="flex items-baseline justify-between gap-4 text-meta text-tinta-2">
        {nome}
        <Link href={href} className="flex-none text-acao underline underline-offset-3 pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center">
          {link}
        </Link>
      </h3>
      <p className="text-nota">{valor}</p>
      <div className="mt-1 text-meta text-tinta-3">{children}</div>
    </div>
  );
}

function Pulso({ fontes, precisao, corte, agora }: { fontes: SourcesStatus; precisao: Rate; corte: number; agora: string }) {
  const falhando = fontes.total - fontes.online;
  return (
    <Painel titulo="Pulso">
      <div>
      <Medida nome="Última coleta" valor={fontes.lastRun ? <Numero>{`${fontes.online} de ${fontes.total}`}</Numero> : "Nenhuma"} href="/fontes" link="Ver Fontes">
        {fontes.lastRun ? `fontes no ar, ${age(fontes.lastRun, agora)}` : "A primeira leva menos de um minuto."}
        {falhando > 0 && (
          <p className="mt-1 flex items-center gap-1 text-alerta">
            <TriangleAlert size={16} aria-hidden="true" />
            {vezes(falhando, "fonte com falha", "fontes com falha")}
          </p>
        )}
      </Medida>
      <Medida nome="Precisão da IA" valor={precisao.total > 0 ? <Numero>{percent(precisao.up, precisao.total)}</Numero> : "Sem votos"} href="/evals" link="Ver Evals">
        {precisao.total > 0 ? `você aprovou ${precisao.up} de ${precisao.total} acima do corte ${corte}` : "Marque em Vagas o que foi boa e o que foi má recomendação."}
      </Medida>
      </div>
    </Painel>
  );
}

export interface Dia {
  perfil: ProfileSummary;
  itens: readonly BoardItem[];
  esperando: Waiting;
  acima: number;
  fontes: SourcesStatus;
  precisao: Rate;
  radar: Radar;
}

const Falta = ({ passos }: { passos: readonly Passo[] }) => (
  <Painel titulo="Para o MiraVagas trabalhar inteiro">
    <Passos passos={passos} />
  </Painel>
);

/** Sem perfil não há o que procurar: os passos são a tela. */
export function HojeSemPerfil({ passos, agora }: { passos: readonly Passo[]; agora: string }) {
  return (
    <div className="flex flex-1 flex-col mesa:h-full">
      <Moldura contexto={longDate(agora)} titulo="Hoje" resumo="Nenhum perfil cadastrado" />
      <div className="area area-rola flex-1 mesa:min-h-0 mesa:overflow-y-auto">
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-2 p-2 larga:grid-cols-[minmax(0,8fr)_minmax(0,5fr)]">
          <Painel titulo="Comece pelo seu currículo">
            <p className="max-w-[60ch] text-tinta-2">Envie o que você já usa. O perfil sai preenchido, e você só confere.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href="/perfis/importar" className={botao("acao")}>
                <FileUp size={16} />
                Importar currículo
              </Link>
              <Link href="/perfis/novo" className={botao("linha")}>
                <Plus size={16} />
                Criar à mão
              </Link>
            </div>
          </Painel>
          <Falta passos={passos} />
        </div>
      </div>
    </div>
  );
}

export function TelaHoje({ perfil, itens, esperando, acima, fontes, precisao, radar, passos, agora }: Dia & { passos: readonly Passo[]; agora: string }) {
  const conferir = paraConferir(esperando, perfil, agora);
  const melhores = paraAbrir(esperando, agora);
  const pedem = esperando.drafts.length + (esperando.facts > 0 ? 1 : 0);
  // O opcional não segura a lista na tela para sempre.
  const falta = passos.some(({ feito, opcional }) => !feito && !opcional);
  const novo = itens.length === 0 && pedem === 0;
  const escondidos = Math.max(0, esperando.drafts.length - SHOWN) + Math.max(0, esperando.best.length - SHOWN);
  const espera = (
    <Painel titulo="Esperando você" link={escondidos > 0 ? { href: "/vagas", rotulo: `Mais ${integer(escondidos)} em Vagas` } : undefined}>
      {conferir.length + melhores.length > 0 ? (
        <>
          <Grupo titulo="Para conferir" decisoes={conferir} />
          <Grupo titulo="Novas acima do corte" decisoes={melhores} />
        </>
      ) : (
        <>
          <p className="max-w-[52ch] text-tinta-2">Rascunhos para revisar, fatos para confirmar e as melhores vagas novas aparecem aqui.</p>
          {!novo && (
            <Link href="/vagas" className={botao("linha", "mt-4")}>
              Abrir Vagas
            </Link>
          )}
        </>
      )}
    </Painel>
  );
  return (
    <div className="flex flex-1 flex-col mesa:h-full">
      <Cabecalho
        key={perfil.id}
        perfilId={perfil.id}
        radar={radar}
        contexto={`${perfil.name}, ${longDate(agora)}${perfil.sample ? ". Dados de exemplo." : ""}`}
        resumo={
          <>
            {pedem > 0 ? (
              <>
                <strong className="font-semibold text-tinta">{integer(pedem)}</strong> {pedem === 1 ? "coisa espera" : "coisas esperam"} você
              </>
            ) : (
              "Nada esperando você agora"
            )}
            {acima > 0 && (
              <>
                {" e "}
                <Link href="/vagas" className="text-acao underline underline-offset-3">
                  {integer(acima)} acima do corte
                </Link>
              </>
            )}
          </>
        }
      />
      <div className="area area-rola flex-1 mesa:min-h-0 mesa:overflow-y-auto">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-2 p-2">
          {itens.length > 0 && <Funil itens={itens} perfil={perfil} agora={agora} />}
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-2 larga:grid-cols-[minmax(0,8fr)_minmax(0,5fr)]">
            {novo && falta ? <Falta passos={passos} /> : espera}
            <div className={`grid grid-cols-[minmax(0,1fr)] gap-2 ${falta ? "mesa:max-larga:grid-cols-2 mesa:max-larga:items-start" : ""}`}>
              {falta && (novo ? espera : <Falta passos={passos} />)}
              <Pulso fontes={fontes} precisao={precisao} corte={perfil.cutoff} agora={agora} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
