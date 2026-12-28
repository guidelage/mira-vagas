"use client";

import { Check, WandSparkles, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { applyChangesAction, proposeAction, undoChangesAction } from "@/app/(app)/actions";
import type { Adjustable, Change } from "@/lib/adjust/changes";
import { cost, integer, money } from "@/lib/format";
import { floorOf, LEVEL_NAMES } from "@/lib/profiles/learned";
import { Pensando } from "../affect/pensando";
import { botao } from "../botao";
import { Janela, useFecharJanela } from "../janela";
import { MODALIDADES, textoDaRegra, VINCULOS } from "./rotulos";

type Proposta = NonNullable<Awaited<ReturnType<typeof proposeAction>>["proposal"]>;

const GRUPOS: { titulo: string; tipos: readonly Change["kind"][] }[] = [
  { titulo: "Termos de busca", tipos: ["drop", "add"] },
  { titulo: "O que não mostrar", tipos: ["block", "level", "avoid", "allow"] },
  { titulo: "Condições", tipos: ["floor", "location", "regimes", "modes", "age"] },
];

const lista = (nomes: readonly string[]) => (nomes.length === 0 ? "qualquer um" : new Intl.ListFormat("pt-BR").format(nomes));

/** A mudança em palavras e, quando troca um valor, o que vale hoje. */
function texto(mudanca: Change, perfil: Adjustable): { frase: string; hoje?: string } {
  switch (mudanca.kind) {
    case "drop":
      return { frase: `Deixar de procurar ${mudanca.value}` };
    case "add":
      return { frase: `Procurar ${mudanca.value}` };
    case "block":
      return { frase: `Não mostrar cargos com "${mudanca.value}"` };
    case "level":
      return { frase: `Não mostrar vagas de nível ${LEVEL_NAMES[mudanca.value]}` };
    case "avoid":
      return { frase: `Não mostrar trabalho em ${mudanca.value}` };
    case "allow": {
      const regra = perfil.learned.find(({ id }) => id === mudanca.value);
      return { frase: `Tirar a regra: ${regra ? textoDaRegra(regra) : "já removida"}` };
    }
    case "location":
      return { frase: `Local: ${mudanca.value}`, hoje: perfil.location ?? "não informado" };
    case "regimes":
      return { frase: `Vínculo: ${lista(mudanca.value.map((um) => VINCULOS[um]))}`, hoje: lista(perfil.regimes.map((um) => VINCULOS[um])) };
    case "modes":
      return { frase: `Modalidade: ${lista(mudanca.value.map((um) => MODALIDADES[um]))}`, hoje: lista(perfil.workModes.map((um) => MODALIDADES[um])) };
    case "age":
      return { frase: mudanca.value === null ? "Anúncios de qualquer data" : `Publicadas há no máximo ${mudanca.value} dias`, hoje: perfil.maxAgeDays === null ? "sem limite" : `${perfil.maxAgeDays} dias` };
    case "floor": {
      const nome = mudanca.period === "month" ? "Salário mínimo por mês" : "Valor mínimo por hora";
      const agora = floorOf(perfil, mudanca.period);
      return {
        frase: mudanca.cents === null ? `${nome}: sem mínimo` : `${nome}: ${money({ amount: mudanca.cents / 100, currency: mudanca.currency })}. O que pagar menos sai da lista`,
        hoje: agora ? money({ amount: agora.cents / 100, currency: agora.currency }) : "sem mínimo",
      };
    }
  }
}

function Revisao({ proposta, perfil, marcadas, alternar }: { proposta: Proposta; perfil: Adjustable; marcadas: ReadonlySet<number>; alternar: (i: number) => void }) {
  const itens = proposta.changes.map((mudanca, i) => ({ mudanca, i }));
  return GRUPOS.map(({ titulo, tipos }) => {
    const doGrupo = itens.filter(({ mudanca }) => tipos.includes(mudanca.kind)).sort((a, b) => tipos.indexOf(a.mudanca.kind) - tipos.indexOf(b.mudanca.kind));
    if (doGrupo.length === 0) return null;
    return (
      <fieldset key={titulo} className="mt-6">
        <legend className="mb-1 text-meta text-tinta-3">{titulo}</legend>
        {doGrupo.map(({ mudanca, i }) => {
          const { frase, hoje } = texto(mudanca, perfil);
          return (
            <label key={i} className="group relative -mx-2 flex min-h-10 items-start gap-3 rounded-controle px-2 py-2 hover:bg-rebaixo/50 has-focus-visible:outline-2 has-focus-visible:outline-acao max-mesa:min-h-11 pointer-coarse:min-h-11">
              <input type="checkbox" checked={marcadas.has(i)} onChange={() => alternar(i)} className="absolute inset-0 size-full cursor-pointer appearance-none opacity-0" />
              <span aria-hidden="true" className="mt-0.5 flex size-5 flex-none items-center justify-center rounded-marca border border-linha-campo text-acao-texto group-has-checked:border-acao group-has-checked:bg-acao">
                <Check size={16} className="invisible group-has-checked:visible" />
              </span>
              <span className="min-w-0 wrap-anywhere group-not-has-checked:text-tinta-3">
                {frase}
                {hoje && <span className="block text-meta text-tinta-3">Hoje: {hoje}</span>}
              </span>
            </label>
          );
        })}
      </fieldset>
    );
  });
}

function Painel({ perfilId, perfil, temIA }: { perfilId: string; perfil: Adjustable; temIA: boolean }) {
  const fechar = useFecharJanela(() => {});
  const id = useId();
  const [pedido, setPedido] = useState("");
  const [proposta, setProposta] = useState<Proposta | null>(null);
  /** Como o perfil estava quando a proposta chegou: é com ele que se compara. */
  const [antes, setAntes] = useState(perfil);
  const [marcadas, setMarcadas] = useState<ReadonlySet<number>>(new Set());
  const [feito, setFeito] = useState<{ applied: number; hidden: number } | null>(null);
  const [recado, setRecado] = useState("");
  const [problema, setProblema] = useState("");
  /** Quem falhou foi a IA: a saída é em Conexões. */
  const [daIA, setDaIA] = useState(false);
  const [trabalhando, iniciar] = useTransition();
  const titulo = useRef<HTMLHeadingElement>(null);
  const campo = useRef<HTMLTextAreaElement>(null);
  const etapa = feito ? "feito" : proposta ? "revisar" : "pedir";
  useEffect(() => {
    if (etapa === "pedir") campo.current?.focus();
    else titulo.current?.focus();
  }, [etapa]);

  function fazer(tarefa: () => Promise<void>, falha: string) {
    if (trabalhando) return;
    setProblema("");
    setRecado("");
    iniciar(async () => {
      try {
        await tarefa();
      } catch {
        setProblema(falha);
      }
    });
  }

  function analisar(evento: FormEvent) {
    evento.preventDefault();
    fazer(async () => {
      const { proposal, problem, ai = false } = await proposeAction(perfilId, pedido);
      setDaIA(ai);
      if (problem || !proposal) return setProblema(problem ?? "Não deu certo. Tente de novo.");
      setAntes(perfil);
      setMarcadas(new Set(proposal.changes.keys()));
      setProposta(proposal);
    }, "O pedido não chegou à IA. Tente de novo.");
  }

  const aplicar = () =>
    fazer(async () => {
      const { errors, applied = 0, hidden = 0 } = await applyChangesAction(perfilId, proposta?.changes.filter((_, i) => marcadas.has(i)));
      if (errors) return setProblema(Object.values(errors).join(" "));
      setFeito({ applied, hidden });
    }, "Nada foi mudado. Tente de novo.");

  const desfazer = () =>
    fazer(async () => {
      await undoChangesAction(perfilId);
      setFeito(null);
      setRecado("Desfeito. O perfil voltou ao que era.");
    }, "Não foi desfeito. Tente de novo.");

  const alternar = (i: number) => {
    setProblema("");
    setMarcadas((atuais) => {
      const proximas = new Set(atuais);
      if (!proximas.delete(i)) proximas.add(i);
      return proximas;
    });
  };

  const moldura = (corpo: ReactNode, barra: ReactNode) => (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-4 pb-8 mesa:px-6">
        <h2 ref={titulo} id="titulo-ajustar" tabIndex={-1} className="text-nota outline-none">
          Ajustar com IA
        </h2>
        {corpo}
      </div>
      <div className="flex-none border-t border-linha px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] mesa:px-6">
        <p role="alert" className="text-meta text-erro not-empty:pb-3 wrap-anywhere">
          {problema}
        </p>
        <div className="flex flex-wrap items-center gap-2">{barra}</div>
      </div>
    </>
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <button type="button" onClick={fechar} className="flex h-12 flex-none items-center gap-2 px-4 font-semibold text-acao -outline-offset-2 mesa:px-6">
        <X size={20} />
        Fechar
      </button>
      {!temIA ? (
        moldura(
          <p className="mt-2 text-tinta-2">Falta ligar uma chave de IA. É ela que lê o seu pedido e propõe as mudanças. Uma chave gratuita já serve.</p>,
          <Link href="/conexoes#chaves" className={botao("acao")}>
            Ligar uma chave em Conexões
          </Link>,
        )
      ) : feito ? (
        moldura(
          <p role="status" className="mt-2 text-tinta-2">
            <strong className="font-semibold text-tinta">
              {integer(feito.applied)} {feito.applied === 1 ? "mudança aplicada" : "mudanças aplicadas"}.
            </strong>{" "}
            {feito.hidden > 0 && `${integer(feito.hidden)} ${feito.hidden === 1 ? "anúncio saiu" : "anúncios saíram"} da lista. `}
            Os termos novos entram na próxima coleta. Tudo fica à vista em Perfis, e dá para corrigir lá.
          </p>,
          <>
            <button type="button" onClick={fechar} className={botao("acao")}>
              Pronto
            </button>
            <button type="button" aria-busy={trabalhando} onClick={desfazer} className={botao("linha")}>
              Desfazer
            </button>
          </>,
        )
      ) : proposta ? (
        moldura(
          <>
            <p className="mt-2 text-tinta-2 wrap-anywhere">{proposta.summary || "Estas são as mudanças que o seu pedido precisa."}</p>
            {proposta.unmet && <p className="mt-2 text-alerta wrap-anywhere">{proposta.unmet}</p>}
            {proposta.changes.length === 0 ? (
              <p className="mt-6">Nada para mudar: o perfil já está assim, ou o pedido não fala da busca.</p>
            ) : (
              <Revisao proposta={proposta} perfil={antes} marcadas={marcadas} alternar={alternar} />
            )}
            {proposta.receipt && (
              <p className="mt-6 text-meta text-tinta-3">
                Lido por {proposta.receipt.model}, por {cost(proposta.receipt.costMicroUsd / 1_000_000)}. Nada foi salvo ainda.
              </p>
            )}
          </>,
          <>
            {proposta.changes.length > 0 && (
              <button type="button" aria-busy={trabalhando} disabled={marcadas.size === 0} onClick={aplicar} className={botao("acao")}>
                Aplicar mudanças
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setProposta(null);
                setProblema("");
                setRecado("");
              }}
              className={botao("linha")}
            >
              Mudar o pedido
            </button>
            {recado && (
              <p role="status" className="basis-full text-meta text-tinta-2">
                {recado}
              </p>
            )}
          </>,
        )
      ) : (
        <form noValidate onSubmit={analisar} className="contents">
          {moldura(
            <>
              <label htmlFor={id} className="mt-2 block text-tinta-2">
                Escreva como falaria com alguém o que quer e o que não quer. Você confere cada mudança antes de valer.
              </label>
              <textarea ref={campo} id={id} rows={6} maxLength={800} value={pedido} onChange={(evento) => setPedido(evento.target.value)} aria-describedby={`${id}-ajuda`} className="campo mt-4 max-h-80 min-h-36" />
              <p id={`${id}-ajuda`} className="mt-1 text-meta text-tinta-3">
                Ex.: não quero auxiliar administrativo nem estágio, só analista ou assistente de RH e DP no Rio, acima de R$ 2.200.
              </p>
            </>,
            trabalhando ? (
              <Pensando fases={["Lendo o pedido e o seu perfil", "Montando as mudanças"]} className="min-h-10 max-mesa:min-h-11" />
            ) : (
              <>
                <button type="submit" className={botao("acao")}>
                  Ver o que muda
                </button>
                {problema && daIA && (
                  <Link href="/conexoes" className={botao("fantasma", "text-acao!")}>
                    Abrir Conexões
                  </Link>
                )}
              </>
            ),
          )}
        </form>
      )}
    </div>
  );
}

/** O painel, para quem já tem de onde abrir. */
export const AjustarComIA = ({ aoFechar, ...resto }: { perfilId: string; perfil: Adjustable; temIA: boolean; aoFechar: () => void }) => (
  <Janela titulo="titulo-ajustar" aoFechar={aoFechar} className="gaveta">
    <Painel {...resto} />
  </Janela>
);

/** Em Perfis, junto do foco de busca. */
export function BotaoAjustar(props: { perfilId: string; perfil: Adjustable; temIA: boolean }) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setAberto(true)} className={botao("linha", "mt-2 w-full")}>
        <WandSparkles size={16} aria-hidden="true" />
        Ajustar com IA
      </button>
      {aberto && <AjustarComIA {...props} aoFechar={() => setAberto(false)} />}
    </>
  );
}
