import { CircleCheck, TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { LlmTask } from "@/generated/prisma/enums";
import type { Failure } from "@/lib/ai/errors";
import type { AgentLine } from "@/lib/evals/agents";
import type { Call, UsageLine } from "@/lib/evals/usage";
import { cost, duration, integer, moment, money } from "@/lib/format";
import { LINHA, NOME, NUMERO, Tabela, TEXTO } from "./tabela";

const FUNCOES: Record<LlmTask, string> = { agent: "Agente de fora", outreach: "Abordagem a cliente", extraction: "Ler currículo", triage: "Dar nota a anúncio", material: "Escrever material" };
/** Por que a primeira da ordem não atendeu. */
const MOTIVOS: Partial<Record<Failure, string>> = {
  rate: "limite por minuto",
  quota: "cota do dia esgotada",
  credit: "conta sem crédito",
  key: "chave recusada",
  permission: "conta sem acesso ao modelo",
  model: "modelo fora do ar",
  size: "pedido grande demais para o plano",
  timeout: "demorou demais",
  offline: "sem conexão",
  provider: "provedor fora do ar",
};
const usd = (micro: number) => cost(micro / 1_000_000);
const tempo = (ms: number | null) => (ms === null ? "sem medida" : duration(ms));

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

/** Em contêiner estreito ficam os três campos que importam, e o resto desce para baixo do nome. */
const SO_LARGO = "@max-2xl:hidden";
const SO_ESTREITO = "block font-normal text-tinta-2 @2xl:hidden";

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
                <span className="block font-normal text-tinta-2">{FUNCOES[linha.task]}</span>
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

function Chamadas({ chamadas, total }: { chamadas: readonly Call[]; total: number }) {
  return (
    <section aria-labelledby="chamadas" className="@container rounded-folha bg-superficie p-4 shadow-contorno mesa:p-6">
      <h2 id="chamadas" className="text-secao">
        Chamada por chamada
      </h2>
      <p className="mt-1 mb-2 text-tinta-2">
        {total > chamadas.length ? `As ${chamadas.length} mais recentes de ${integer(total)}.` : "Cada vez que o MiraVagas usou ou tentou usar uma IA."}
      </p>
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
                {FUNCOES[chamada.task]}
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
    </section>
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
  chamadas,
  total,
  agentes,
}: {
  gasto: number;
  tetoCents: number;
  linhas: readonly UsageLine[];
  chamadas: readonly Call[];
  total: number;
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
              {total > 0 ? "Nenhuma chamada nos últimos 30 dias." : "Nenhuma chamada ainda. Cada uso de IA aparece aqui com modelo, tokens, tempo e custo."}
            </p>
          )}
        </div>
      </section>
      {agentes.length > 0 && <DeFora linhas={agentes} />}
      {total > 0 && <Chamadas chamadas={chamadas} total={total} />}
    </>
  );
}
