"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { forgetAction, learnAction } from "@/app/(app)/actions";
import { integer, money, typedAmount } from "@/lib/format";
import { LEVEL_NAMES, ownSearches, suggest, type Floor, type LearningProfile, type Suggestion } from "@/lib/profiles/learned";
import type { FeedbackReason, Opportunity } from "@/lib/opportunities/types";
import { botao } from "../botao";
import { Campo, Formulario, Marcacoes, type Resposta } from "../formulario";
import { textoDaRegra, textoDoConflito, TIRAR_E_BLOQUEAR } from "../perfis/rotulos";

const PERIODO: Record<Floor["period"], string> = { month: "por mês", hour: "por hora", total: "por projeto" };
const NIVEIS = LEVEL_NAMES as Readonly<Record<string, string>>;

const TITULOS: Record<Suggestion["kind"], { pergunta: string; salvar: string }> = {
  terms: { pergunta: "Não mostrar mais cargos com", salvar: "Não mostrar mais" },
  floor: { pergunta: "Qual é o mínimo que vale a pena?", salvar: "Usar este mínimo" },
  levels: { pergunta: "Não mostrar mais vagas de nível", salvar: "Não mostrar mais" },
  place: { pergunta: "Qual lugar não serve?", salvar: "Não mostrar este lugar" },
  company: { pergunta: "Bloquear esta empresa?", salvar: "Pôr na lista negra" },
};

/** O primeiro termo já vem marcado, a não ser que esconda a própria busca: aí é a pessoa quem marca. */
const marcados = (options: readonly string[], busca: readonly string[]) => options.slice(0, 1).filter((termo) => ownSearches(termo, busca).length === 0);

function Campos({ sugestao, busca }: { sugestao: Suggestion; busca: readonly string[] }) {
  switch (sugestao.kind) {
    case "terms": {
      const { options } = sugestao;
      return (
        <>
          {options.length > 0 && (
            <Marcacoes nome="escolhidos" legenda="Tirado do título" opcoes={Object.fromEntries(options.map((termo) => [termo, ownSearches(termo, busca).length > 0 ? `${termo}, na sua busca` : termo]))} marcadas={marcados(options, busca)} />
          )}
          <Campo nome="terms" rotulo={options.length > 0 ? "Outro termo" : "Termo"} ajuda="Vale para o título, em qualquer gênero ou plural.">
            {(atributos) => <input {...atributos} autoComplete="off" autoCapitalize="off" className="campo" />}
          </Campo>
        </>
      );
    }
    case "floor": {
      const { amount, currency, period, now } = sugestao;
      const hoje = now ? `Hoje é ${money({ amount: now.cents / 100, currency: now.currency })}. ` : "";
      return (
        <Campo nome="floor" rotulo={`Mínimo ${PERIODO[period]}, em ${{ BRL: "reais", USD: "dólares", EUR: "euros" }[currency]}`} ajuda={`${hoje}O que pagar menos sai da lista. Sem valor informado continua.`}>
          {(atributos) => <input {...atributos} inputMode="decimal" autoComplete="off" defaultValue={typedAmount(amount)} className="campo max-w-48" />}
        </Campo>
      );
    }
    case "levels":
      return <Marcacoes nome="levels" legenda={sugestao.found.length > 0 ? "Este anúncio já vem marcado" : "O título não diz o nível. Marque o que não serve"} opcoes={NIVEIS} marcadas={sugestao.found} />;
    case "place":
      return (
        <Campo nome="place" rotulo="Cidade, bairro ou sigla do estado" ajuda="Vaga remota continua aparecendo.">
          {(atributos) => <input {...atributos} autoComplete="off" defaultValue={sugestao.city ?? ""} className="campo max-w-80" />}
        </Campo>
      );
    case "company":
      return (
        <Campo nome="company" rotulo="Empresa ou site" ajuda="Vale para todos os perfis, e a lista fica em Conexões.">
          {(atributos) => <input {...atributos} autoComplete="off" defaultValue={sugestao.value} className="campo" />}
        </Campo>
      );
  }
}

/** O que o 👎 ensina: uma regra sugerida, que a pessoa confirma ou ajusta ali mesmo, e o Desfazer. */
export function Aprender({ item, motivo, perfil, agoraMesmo }: { item: Opportunity; motivo: FeedbackReason | null; perfil: LearningProfile & { id: string }; /** O motivo acabou de ser marcado: a sugestão já abre. */ agoraMesmo: boolean }) {
  const [aberta, setAberta] = useState(agoraMesmo);
  const [escondidas, setEscondidas] = useState<number | null>(null);
  const [recado, setRecado] = useState("");
  /** Os termos da busca que o bloqueio escolhido esconderia. */
  const [conflitos, setConflitos] = useState<readonly string[]>([]);
  const [falha, setFalha] = useState("");
  const [trabalhando, iniciar] = useTransition();
  const caixa = useRef<HTMLDivElement>(null);
  // O botão do motivo acabou de sumir: o foco vem para o que tomou o lugar dele.
  useEffect(() => {
    if (aberta) caixa.current?.focus({ preventScroll: true });
  }, [aberta]);

  const regras = perfil.learned.filter(({ from }) => from.id === item.id);
  const tiradas = regras.flatMap((regra) => (regra.kind === "term" ? (regra.removed ?? []).map(({ query }) => query) : []));
  const sugestao = motivo && suggest(item, motivo, perfil);

  async function gravar(dados: Record<string, unknown>): Promise<Resposta> {
    const { escolhidos, ...resto } = dados;
    const kind = sugestao?.kind;
    const pedido =
      kind === "terms" ? { terms: [...(Array.isArray(escolhidos) ? escolhidos : []), resto.terms].filter(Boolean).join("\n"), dropSearches: conflitos.length > 0 } : kind === "levels" ? { levels: resto.levels ?? [] } : resto;
    const { hidden, errors } = await learnAction(item.id, pedido);
    if (errors) {
      const campo = kind ?? "";
      return { errors: "rule" in errors ? { [campo]: errors.rule ?? "" } : errors };
    }
    setEscondidas(hidden ?? 0);
    setRecado("");
    return {};
  }

  function conferir(evento: FormEvent<HTMLDivElement>) {
    const form = (evento.target as Element).closest("form");
    if (sugestao?.kind !== "terms" || !form) return;
    const dados = new FormData(form);
    const termos = [...dados.getAll("escolhidos[]"), ...String(dados.get("terms") ?? "").split(/[,;]/)].map((termo) => String(termo).trim()).filter((termo) => termo.length > 2);
    setConflitos(perfil.searchQueries.filter((busca) => termos.some((termo) => ownSearches(termo, [busca]).length > 0)));
  }

  function direto(fazer: () => Promise<Resposta | void>, depois: () => void) {
    if (trabalhando) return;
    setFalha("");
    iniciar(async () => {
      try {
        const motivoDaFalha = Object.values((await fazer())?.errors ?? {})[0];
        if (motivoDaFalha) setFalha(motivoDaFalha);
        else depois();
      } catch {
        setFalha("Não foi salvo. Tente de novo.");
      }
      caixa.current?.focus({ preventScroll: true });
    });
  }

  const desfazer = () =>
    direto(
      () => forgetAction(perfil.id, regras.map(({ id }) => id)),
      () => {
        setEscondidas(null);
        setAberta(false);
        setConflitos([]);
        setRecado("Desfeito. A lista e a busca voltaram ao que eram.");
      },
    );

  if (regras.length === 0 && !motivo) return null;
  return (
    <div ref={caixa} tabIndex={-1} className="pb-4 text-meta outline-none">
      {regras.length > 0 ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <p role="status" className="min-w-0 flex-1 basis-48 text-tinta-2 wrap-anywhere">
            <strong className="font-semibold text-tinta">Regra criada: {regras.map(textoDaRegra).join("; ")}.</strong>{" "}
            {tiradas.length > 0 && `Saiu da busca: ${tiradas.join(", ")}. `}
            {escondidas !== null && (escondidas === 0 ? "Nenhuma outra da lista caía nela. " : `${integer(escondidas)} ${escondidas === 1 ? "saiu" : "saíram"} da lista. `)}
            Vale nas próximas coletas.
          </p>
          <button type="button" aria-busy={trabalhando} onClick={desfazer} className={botao("fantasma", "text-acao!")}>
            Desfazer
          </button>
        </div>
      ) : aberta && sugestao ? (
        <div onInput={conferir}>
          <p className="mb-3 text-corpo font-semibold">{sugestao.kind === "place" && sugestao.city === null ? "Aceitar só trabalho remoto?" : TITULOS[sugestao.kind].pergunta}</p>
          {sugestao.kind === "place" && sugestao.city === null ? (
            <div className="flex flex-wrap gap-2">
              <SoRemoto pedir={() => direto(() => gravar({ remote: true }), () => {})} />
              <AgoraNao fechar={() => setAberta(false)} />
            </div>
          ) : (
            <Formulario
              rotulo={TITULOS[sugestao.kind].pergunta}
              gravar={gravar}
              aoGravar={() => {}}
              textoGravar={conflitos.length > 0 ? TIRAR_E_BLOQUEAR : TITULOS[sugestao.kind].salvar}
              variante="linha"
              focar={false}
              extra={
                <>
                  {sugestao.kind === "place" && sugestao.remote && <SoRemoto pedir={() => direto(() => gravar({ remote: true }), () => {})} />}
                  <AgoraNao fechar={() => setAberta(false)} />
                </>
              }
            >
              <Campos sugestao={sugestao} busca={perfil.searchQueries} />
              <p role="status" className="text-alerta wrap-anywhere empty:hidden">
                {conflitos.length > 0 && textoDoConflito(conflitos, perfil.searchQueries)}
              </p>
            </Formulario>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-x-3">
          <p role="status" className="text-tinta-2">
            {recado || (sugestao ? "Anotado. A IA leva isto em conta nas próximas notas." : "Anotado. O anúncio não dá pista para uma regra, mas a IA leva isto em conta nas próximas notas.")}
          </p>
          {sugestao && (
            <Reabrir
              aoAbrir={() => {
                setRecado("");
                setAberta(true);
              }}
            />
          )}
        </div>
      )}
      <p role="alert" className="text-erro empty:hidden">
        {falha}
      </p>
    </div>
  );
}

const SoRemoto = ({ pedir }: { pedir: () => void }) => (
  <button type="button" onClick={pedir} className={botao("linha")}>
    Aceitar só remoto
  </button>
);

const AgoraNao = ({ fechar }: { fechar: () => void }) => (
  <button type="button" onClick={fechar} className={botao("fantasma")}>
    Agora não
  </button>
);

const Reabrir = ({ aoAbrir }: { aoAbrir: () => void }) => (
  <button type="button" onClick={aoAbrir} className={botao("fantasma", "text-acao!")}>
    Criar regra
  </button>
);
