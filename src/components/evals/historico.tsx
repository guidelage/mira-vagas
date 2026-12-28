"use client";

import { ChevronDown, Search, Trash2, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useOptimistic, useRef, useState, useTransition } from "react";
import { cleanHistoryAction } from "@/app/(app)/evals/actions";
import type { Cleanup, CleanupView, HistoryFilter, Outcome, Period } from "@/lib/evals/history";
import { TASK_NAMES } from "@/lib/evals/tasks";
import type { Call } from "@/lib/evals/usage";
import { integer, moment } from "@/lib/format";
import { botao } from "../botao";
import { BotaoIcone, Seletor } from "../formulario";
import { Janela, useFecharJanela } from "../janela";
import { Segmentado } from "../segmentado";
import { MOTIVOS, SO_ESTREITO, SO_LARGO, tempo, usd } from "./rotulos";
import { LINHA, NOME, NUMERO, Tabela, TEXTO } from "./tabela";

export interface HistoricoProps {
  chamadas: readonly Call[];
  /** Quantas o filtro encontra. */
  achadas: number;
  total: number;
  filtro: HistoryFilter;
  limpezas: Record<Cleanup, CleanupView>;
}

const PERIODOS: readonly { valor: Period; rotulo: string }[] = [
  { valor: "hoje", rotulo: "Hoje" },
  { valor: "7", rotulo: "7 dias" },
  { valor: "30", rotulo: "30 dias" },
  { valor: "tudo", rotulo: "Tudo" },
];
const SITUACOES: Record<Outcome, string> = { todas: "Todas", falhas: "Falhas", reserva: "Reserva assumiu" };
const POR_VEZ = 20;
const vezes = (total: number, um: string, varios: string) => `${integer(total)} ${total === 1 ? um : varios}`;

/** O filtro mora no endereço da página: voltar, recarregar e guardar o link funcionam. */
function endereco({ period, outcome, search, take }: HistoryFilter): string {
  const partes = new URLSearchParams();
  if (period !== "tudo") partes.set("periodo", period);
  if (outcome !== "todas") partes.set("status", outcome);
  if (search) partes.set("q", search);
  if (take > POR_VEZ) partes.set("ver", String(take));
  return partes.size > 0 ? `?${partes}` : "";
}

function TabelaDeChamadas({ chamadas }: { chamadas: readonly Call[] }) {
  return (
    <Tabela
      legenda="Chamadas de IA, da mais recente para a mais antiga"
      colunas={[
        { titulo: "Função" },
        { titulo: "Modelo", classe: SO_LARGO, texto: true },
        { titulo: "Entrada", classe: SO_LARGO },
        { titulo: "Saída", classe: SO_LARGO },
        { titulo: "Tempo", classe: SO_LARGO },
        { titulo: "Custo" },
      ]}
    >
      <tbody>
        {chamadas.map((chamada) => (
          <tr key={chamada.id} className={`${LINHA} align-top`}>
            <th scope="row" className={NOME}>
              {TASK_NAMES[chamada.task]}
              <span className="block font-normal text-tinta-2">
                {chamada.task === "outreach" ? "De antes da separação" : (chamada.profile ?? "Perfil apagado")}, {moment(chamada.at)}
              </span>
              <span className={SO_ESTREITO}>
                {chamada.model}, {integer(chamada.tokensIn + chamada.tokensOut)} tokens, {tempo(chamada.latencyMs)}
              </span>
              {chamada.covering && (
                <span className="block font-normal text-alerta">
                  Reserva no lugar de {chamada.covering.model}
                  {chamada.covering.reason && MOTIVOS[chamada.covering.reason] && `: ${MOTIVOS[chamada.covering.reason]}`}
                </span>
              )}
              {chamada.retries > 0 && (
                <span className="block font-normal text-tinta-2">
                  {chamada.retries === 1 ? "Esperou e tentou de novo 1 vez" : `Esperou e tentou de novo ${chamada.retries} vezes`}
                </span>
              )}
              {chamada.status === "failed" && <span className="block font-normal text-erro">Falhou. {chamada.error}</span>}
              {chamada.status === "running" && <span className="block font-normal text-tinta-3">Sem resposta registrada</span>}
            </th>
            <td className={`${TEXTO} ${SO_LARGO}`}>
              {chamada.model}
              <span className="block text-tinta-2">{chamada.provider}</span>
            </td>
            <td className={`${NUMERO} ${SO_LARGO}`}>{integer(chamada.tokensIn)}</td>
            <td className={`${NUMERO} ${SO_LARGO}`}>{integer(chamada.tokensOut)}</td>
            <td className={`${NUMERO} ${SO_LARGO}`}>{tempo(chamada.latencyMs)}</td>
            <td className={NUMERO}>{usd(chamada.costMicroUsd)}</td>
          </tr>
        ))}
      </tbody>
    </Tabela>
  );
}

const LIMPEZAS: readonly { valor: Cleanup; rotulo: string }[] = [
  { valor: "30", rotulo: "Limpar com mais de 30 dias" },
  { valor: "7", rotulo: "Limpar com mais de 7 dias" },
  { valor: "hoje", rotulo: "Limpar anteriores a hoje" },
];

function Limpeza({ limpezas, aoLimpar }: { limpezas: Record<Cleanup, CleanupView>; aoLimpar: (sairam: number) => void }) {
  const fechar = useFecharJanela(() => {});
  const [escolha, setEscolha] = useState<Cleanup | null>(() => LIMPEZAS.find(({ valor }) => limpezas[valor].calls > 0)?.valor ?? null);
  const [falhou, setFalhou] = useState(false);
  const [limpando, iniciar] = useTransition();
  const quantos = escolha ? limpezas[escolha].calls : 0;

  function limpar() {
    if (!escolha || limpando) return;
    setFalhou(false);
    iniciar(async () => {
      try {
        aoLimpar(await cleanHistoryAction(escolha));
        fechar();
      } catch {
        setFalhou(true);
      }
    });
  }

  return (
    <div className="p-4 mesa:p-6">
      <h2 id="titulo-limpeza" className="text-secao">
        Limpar histórico
      </h2>
      <p className="mt-1 text-tinta-2">O que você gastou hoje fica sempre, porque é por ele que o teto do dia funciona.</p>
      <fieldset className="mt-4 grid gap-2">
        <legend className="sr-only">O que limpar</legend>
        {LIMPEZAS.map(({ valor, rotulo }) => {
          const { calls, costMicroUsd } = limpezas[valor];
          return (
            <label
              key={valor}
              className="relative flex min-h-14 items-center gap-3 rounded-cartao px-3 py-2 shadow-contorno not-has-disabled:hover:bg-rebaixo/50 has-checked:bg-acao-suave has-disabled:cursor-default has-disabled:shadow-none has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-acao"
            >
              <input type="radio" name="limpeza" value={valor} checked={escolha === valor} disabled={calls === 0} onChange={() => setEscolha(valor)} className="peer absolute inset-0 size-full cursor-pointer appearance-none opacity-0 disabled:cursor-default" />
              <span aria-hidden="true" className="size-5 flex-none rounded-pilula border border-linha-campo peer-checked:border-6 peer-checked:border-acao peer-disabled:opacity-60" />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{rotulo}</span>
                <span className="block text-meta text-tinta-2">{calls === 0 ? "Nada para tirar" : `${calls === 1 ? "Sai" : "Saem"} ${vezes(calls, "registro", "registros")}, de ${usd(costMicroUsd)}`}</span>
              </span>
            </label>
          );
        })}
      </fieldset>
      <p className="mt-4 text-meta text-tinta-2">Não dá para desfazer. O que sair deixa de contar no resumo de 30 dias. As notas e os votos ficam.</p>
      <p role="alert" className="mt-2 text-meta text-erro empty:hidden">
        {falhou && "Não foi limpo. Tente de novo."}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" aria-busy={limpando} disabled={quantos === 0} onClick={limpar} className={botao("perigo")}>
          {quantos === 0 ? "Limpar" : `Limpar ${vezes(quantos, "registro", "registros")}`}
        </button>
        <button type="button" onClick={fechar} className={botao("linha")}>
          Cancelar
        </button>
      </div>
    </div>
  );
}

export function Historico({ chamadas, achadas, total, filtro: salvo, limpezas }: HistoricoProps) {
  const rota = usePathname();
  const router = useRouter();
  const campo = useId();
  const [filtro, mostrar] = useOptimistic(salvo);
  const [buscando, iniciar] = useTransition();
  const [texto, setTexto] = useState(salvo.search);
  const [limpando, setLimpando] = useState(false);
  const [sairam, setSairam] = useState<number | null>(null);
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined);
  const refBusca = useRef<HTMLInputElement>(null);
  useEffect(() => () => clearTimeout(espera.current), []);

  /** Mudar o filtro recomeça do topo da lista; só o Mostrar mais leva `take`. */
  function mudar(parte: Partial<HistoryFilter>) {
    clearTimeout(espera.current);
    const proximo = { ...filtro, search: texto.trim(), take: POR_VEZ, ...parte };
    iniciar(() => {
      mostrar(proximo);
      router.replace(rota + endereco(proximo), { scroll: false });
    });
  }
  function digitar(valor: string) {
    setTexto(valor);
    clearTimeout(espera.current);
    espera.current = setTimeout(() => mudar({ search: valor.trim() }), 300);
  }
  function tirarFiltros() {
    setTexto("");
    mudar({ period: "tudo", outcome: "todas", search: "" });
    refBusca.current?.focus({ preventScroll: true });
  }

  const filtrado = salvo.period !== "tudo" || salvo.outcome !== "todas" || salvo.search !== "";
  const resta = achadas - chamadas.length;
  return (
    <section aria-labelledby="chamadas" className="@container rounded-folha bg-superficie p-4 shadow-contorno mesa:p-6">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div>
          <h2 id="chamadas" className="text-secao">
            Chamada por chamada
          </h2>
          <p role="status" className="mt-1 text-tinta-2">
            {achadas === 0 ? "Nenhuma com este filtro." : resta > 0 ? `As ${integer(chamadas.length)} mais recentes de ${vezes(achadas, "chamada", "chamadas")}.` : `${vezes(achadas, "chamada", "chamadas")}${filtrado ? " com este filtro" : ""}.`}
            {sairam !== null && ` ${vezes(sairam, "registro saiu", "registros saíram")} do histórico.`}
          </p>
        </div>
        <button type="button" onClick={() => {
            setSairam(null);
            setLimpando(true);
          }} className={botao("linha")}>
          <Trash2 size={16} />
          Limpar histórico
        </button>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Segmentado nome="periodo" legenda="Período" opcoes={PERIODOS} valor={filtro.period} aoMudar={(period) => mudar({ period })} className="max-mesa:w-full max-mesa:*:px-1" />
        <Seletor key={filtro.outcome} name="situacao" aria-label="Situação" opcoes={SITUACOES} defaultValue={filtro.outcome} onChange={(valor) => mudar({ outcome: valor as Outcome })} className="w-44 max-mesa:flex-1" />
        <div className="relative min-w-56 flex-1">
          <label htmlFor={campo} className="sr-only">
            Buscar por modelo ou função
          </label>
          <Search size={16} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-tinta-3" />
          <input ref={refBusca} id={campo} type="text" value={texto} onChange={(evento) => digitar(evento.target.value)} placeholder="Modelo ou função" autoComplete="off" enterKeyHint="search" className="campo px-10!" />
          {texto && (
            <BotaoIcone
              rotulo="Limpar busca"
              onClick={() => {
                setTexto("");
                mudar({ search: "" });
                refBusca.current?.focus();
              }}
              className="absolute top-0 right-0"
            >
              <X size={16} />
            </BotaoIcone>
          )}
        </div>
      </div>

      <div aria-busy={buscando} className="mt-2 transition-opacity duration-120 aria-busy:opacity-60">
        {achadas === 0 ? (
          <div className="flex flex-wrap items-center gap-4 py-6">
            <p className="text-tinta-2">Nenhuma chamada combina com o que você escolheu.</p>
            <button type="button" onClick={tirarFiltros} className={botao("linha")}>
              Tirar filtros
            </button>
          </div>
        ) : (
          <TabelaDeChamadas chamadas={chamadas} />
        )}
      </div>
      {resta > 0 && (
        <button type="button" aria-busy={buscando} onClick={() => mudar({ take: salvo.take + POR_VEZ })} className={botao("linha", "mt-4 max-mesa:w-full")}>
          <ChevronDown size={16} />
          Mostrar mais {integer(Math.min(resta, POR_VEZ))}
        </button>
      )}
      {limpando && (
        <Janela titulo="titulo-limpeza" aoFechar={() => setLimpando(false)} className="dialogo">
          <Limpeza limpezas={limpezas} aoLimpar={setSairam} />
        </Janela>
      )}
      <span className="sr-only">{total > achadas ? `${integer(total)} no registro inteiro.` : ""}</span>
    </section>
  );
}
