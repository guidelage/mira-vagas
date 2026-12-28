import { CircleCheck, TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { AgentLine } from "@/lib/evals/agents";
import { TASK_NAMES } from "@/lib/evals/tasks";
import type { UsageLine } from "@/lib/evals/usage";
import { integer, money } from "@/lib/format";
import { Historico, type HistoricoProps } from "./historico";
import { SO_ESTREITO, SO_LARGO, tempo, usd } from "./rotulos";
import { LINHA, NOME, NUMERO, Tabela } from "./tabela";

/** Quanto do teto do dia já foi. A cor só muda quando muda o que a pessoa pode fazer. */
function GastoDeHoje({ gasto, tetoCents }: { gasto: number; tetoCents: number }) {
  const teto = tetoCents * 10_000;
  const parte = teto === 0 ? 1 : Math.min(gasto / teto, 1);
  const textoDoTeto = money({ amount: tetoCents / 100, currency: "USD" });
  const [estado, cor, barra] =
    teto === 0
      ? ["IA pausada: o teto está em zero.", "text-alerta", "bg-linha-campo"]
      : gasto >= teto
        ? ["Teto atingido. A IA volta à meia-noite.", "text-erro", "bg-erro"]
        : parte >= 0.8
          ? [`Perto do teto. Sobram ${usd(teto - gasto)}.`, "text-alerta", "bg-alerta"]
          : [`Sobram ${usd(teto - gasto)}.`, "text-tinta-2", "bg-tinta"];
  const Icone = parte >= 0.8 ? TriangleAlert : CircleCheck;
  return (
    <div>
      <h3 className="text-meta text-tinta-3">Gasto hoje</h3>
      <p className="mt-1 text-folha">{usd(gasto)}</p>
      <p className="text-tinta-2">de {textoDoTeto} do teto por dia</p>
      <div
        role="meter"
        aria-label="Gasto de hoje frente ao teto"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(parte * 100)}
        aria-valuetext={`${usd(gasto)} de ${textoDoTeto}`}
        className="mt-4 h-2 overflow-hidden rounded-pilula bg-linha"
      >
        <div className={`h-full rounded-pilula ${barra} ${gasto > 0 || teto === 0 ? "min-w-1" : ""}`} style={{ width: `${parte * 100}%` }} />
      </div>
      <p className={`mt-2 flex gap-2 text-meta ${cor}`}>
        <Icone size={16} className="mt-0.5" />
        {estado}
      </p>
      <Link href="/conexoes#teto" className="mt-2 inline-flex min-h-10 items-center text-acao underline underline-offset-3 max-mesa:min-h-11">
        Mudar o teto
      </Link>
    </div>
  );
}

function Extrato({ linhas }: { linhas: readonly UsageLine[] }) {
  const soma = (campo: "calls" | "tokensIn" | "tokensOut" | "costMicroUsd") => linhas.reduce((total, linha) => total + linha[campo], 0);
  return (
    <div className="@container">
      <h3 className="text-meta text-tinta-3">Últimos 30 dias, por modelo e função</h3>
      <Tabela
        legenda="Consumo dos últimos 30 dias por modelo e função"
        colunas={[
          { titulo: "Modelo" },
          { titulo: "Chamadas" },
          { titulo: "Tokens de entrada", classe: SO_LARGO },
          { titulo: "Tokens de saída", classe: SO_LARGO },
          { titulo: "Tempo médio", classe: SO_LARGO },
          { titulo: "Custo" },
        ]}
      >
        <tbody>
          {linhas.map((linha) => (
            <tr key={linha.provider + linha.model + linha.task} className={`${LINHA} align-top`}>
              <th scope="row" className={NOME}>
                {linha.model}
                <span className="block font-normal text-tinta-2">{TASK_NAMES[linha.task]}</span>
                <span className={SO_ESTREITO}>
                  {integer(linha.tokensIn + linha.tokensOut)} tokens, {tempo(linha.latencyMs)}
                </span>
              </th>
              <td className={NUMERO}>
                {integer(linha.calls)}
                {linha.failed > 0 && <span className="block text-erro">{integer(linha.failed)} {linha.failed === 1 ? "falhou" : "falharam"}</span>}
                {linha.covered > 0 && <span className="block text-tinta-2">{integer(linha.covered)} como reserva</span>}
              </td>
              <td className={`${NUMERO} ${SO_LARGO}`}>{integer(linha.tokensIn)}</td>
              <td className={`${NUMERO} ${SO_LARGO}`}>{integer(linha.tokensOut)}</td>
              <td className={`${NUMERO} ${SO_LARGO}`}>{tempo(linha.latencyMs)}</td>
              <td className={NUMERO}>{usd(linha.costMicroUsd)}</td>
            </tr>
          ))}
        </tbody>
        {linhas.length > 1 && (
          <tfoot>
            <tr className="border-t border-linha-forte font-semibold">
              <th scope="row" className={NOME}>
                Total
              </th>
              <td className={NUMERO}>{integer(soma("calls"))}</td>
              <td className={`${NUMERO} ${SO_LARGO}`}>{integer(soma("tokensIn"))}</td>
              <td className={`${NUMERO} ${SO_LARGO}`}>{integer(soma("tokensOut"))}</td>
              <td className={`${NUMERO} ${SO_LARGO}`} />
              <td className={NUMERO}>{usd(soma("costMicroUsd"))}</td>
            </tr>
          </tfoot>
        )}
      </Tabela>
    </div>
  );
}

/** O que os agentes informaram pela API. Outro bolso: não passa pela chave nem pelo teto do MiraVagas. */
function DeFora({ linhas }: { linhas: readonly AgentLine[] }) {
  const total = linhas.reduce((soma, { costMicroUsd }) => soma + costMicroUsd, 0);
  return (
    <section aria-labelledby="agentes" className="@container rounded-folha bg-superficie p-4 shadow-contorno mesa:p-6">
      <h2 id="agentes" className="text-secao">
        Agentes de fora
      </h2>
      <p className="mt-1 mb-2 text-tinta-2">
        {usd(total)} em 30 dias, pelo que cada um informou. Não conta no teto do MiraVagas.
      </p>
      <Tabela
        legenda="Gasto informado por agentes de fora nos últimos 30 dias"
        colunas={[
          { titulo: "Agente" },
          { titulo: "Informes" },
          { titulo: "Tokens de entrada", classe: SO_LARGO },
          { titulo: "Tokens de saída", classe: SO_LARGO },
          { titulo: "Custo" },
        ]}
      >
        <tbody>
          {linhas.map(({ agent, model, reports, tokensIn, tokensOut, costMicroUsd }) => (
            <tr key={`${agent} ${model}`} className={`${LINHA} align-top`}>
              <th scope="row" className={NOME}>
                {agent}
                <span className="block font-normal text-tinta-2">{model}</span>
                <span className={SO_ESTREITO}>{integer(tokensIn + tokensOut)} tokens</span>
              </th>
              <td className={NUMERO}>{integer(reports)}</td>
              <td className={`${NUMERO} ${SO_LARGO}`}>{integer(tokensIn)}</td>
              <td className={`${NUMERO} ${SO_LARGO}`}>{integer(tokensOut)}</td>
              <td className={NUMERO}>{costMicroUsd === 0 ? "não informado" : usd(costMicroUsd)}</td>
            </tr>
          ))}
        </tbody>
      </Tabela>
    </section>
  );
}

/** O dinheiro é um só: aqui entram todos os perfis. */
export function Custos({
  gasto,
  tetoCents,
  linhas,
  historico,
  agentes,
}: {
  gasto: number;
  tetoCents: number;
  linhas: readonly UsageLine[];
  historico: HistoricoProps;
  agentes: readonly AgentLine[];
}) {
  const cobertas = linhas.reduce((soma, { covered }) => soma + covered, 0);
  return (
    <>
      <section aria-labelledby="custos" className="rounded-folha bg-superficie p-4 shadow-contorno mesa:p-6">
        <h2 id="custos" className="text-secao">
          Quanto a IA custou
        </h2>
        <p className="mt-1 text-tinta-2">
          Todos os perfis. Dado de exemplo não entra.
          {cobertas > 0 && ` Em ${integer(cobertas)} ${cobertas === 1 ? "chamada, a reserva assumiu" : "chamadas, a reserva assumiu"} o lugar da primeira IA.`}
        </p>
        <div className="mt-6 grid gap-8 larga:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] larga:gap-12">
          <GastoDeHoje gasto={gasto} tetoCents={tetoCents} />
          {linhas.length > 0 ? (
            <Extrato linhas={linhas} />
          ) : (
            <p className="text-tinta-2">
              {historico.total > 0 ? "Nenhuma chamada nos últimos 30 dias." : "Nenhuma chamada ainda. Cada uso de IA aparece aqui com modelo, tokens, tempo e custo."}
            </p>
          )}
        </div>
      </section>
      {agentes.length > 0 && <DeFora linhas={agentes} />}
      {historico.total > 0 && <Historico {...historico} />}
    </>
  );
}
