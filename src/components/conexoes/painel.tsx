import type { ReactNode } from "react";
import { CATALOG, PROVIDERS, typicalCost, type Provider, type Task } from "@/lib/ai/catalog";
import { codeOf, modelsOf, type Connections } from "@/lib/ai/connections";
import { age, cost, duration, money } from "@/lib/format";
import { Moldura } from "../moldura";
import type { AgentKeyView } from "@/lib/api/keys";
import type { ImportedView } from "@/lib/api/skills";
import type { HostView } from "@/lib/dossier/host";
import type { Writing } from "@/lib/materials/style";
import { Abas } from "./abas";
import { Agentes } from "./agentes";
import { Escrita, ListaNegra, Teto } from "./ajustes";
import { Chaves, type LinhaDeChave } from "./chaves";
import { Cloudflare } from "./cloudflare";
import { Modelo } from "./modelo";
import { Reddit } from "./reddit";
import { Rede, type EstadoDaRede } from "./rede";
import { Skills } from "./skills";

/** Título à esquerda, controle à direita (DESIGN.md, 6.2). */
function Grupo({ id, titulo, texto, children }: { id: string; titulo: string; texto: ReactNode; children: ReactNode }) {
  return (
    <section
      aria-labelledby={id}
      className="grid gap-4 border-linha py-8 not-first:border-t mesa:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] mesa:gap-12"
    >
      <div>
        <h2 id={id} className="scroll-mt-7 text-secao">
          {titulo}
        </h2>
        <p className="mt-1 max-w-[48ch] text-tinta-2">{texto}</p>
      </div>
      <div className="@container min-w-0">{children}</div>
    </section>
  );
}

const dolar = (usd: number) => money({ amount: usd, currency: "USD" });

function Resumo({ conexoes: { keys, capCents, spentTodayMicroUsd } }: { conexoes: Connections }) {
  const ligadas = PROVIDERS.flatMap((provedor) => keys[provedor] ?? []);
  const comProblema = ligadas.filter(({ health }) => health !== "ok").length;
  if (ligadas.length === 0) return <>Nenhuma IA ligada. Falta uma chave para o MiraVagas ler currículos e dar notas.</>;
  return (
    <>
      <strong className="font-semibold text-tinta">{ligadas.length}</strong> {ligadas.length === 1 ? "IA ligada" : "IAs ligadas"}
      {comProblema > 0 && (
        <>
          {", "}
          <strong className="font-semibold text-alerta">{comProblema} com problema</strong>
        </>
      )}
      {" e "}
      <strong className="font-semibold text-tinta">{cost(spentTodayMicroUsd / 1_000_000)}</strong> gastos hoje, {capCents === 0 ? "com a IA pausada" : `de ${dolar(capCents / 100)}`}
    </>
  );
}

/** Abaixo de um centavo o valor vai até a quarta casa; acima, duas bastam. */
const aproximado = (usd: number) =>
  usd < 0.01 ? cost(usd) : dolar(Math.round(usd * 100) / 100);

/** Os do catálogo e, na NVIDIA, os que a pessoa escreveu e estão na ordem. */
function modelosLigados(tarefa: Task, { keys, chains }: Connections) {
  return Object.fromEntries(
    PROVIDERS.filter((provedor) => keys[provedor]).map((provedor) => [
      CATALOG[provedor].name,
      Object.fromEntries(
        [...new Map([...modelsOf(provedor, keys[provedor]), ...chains[tarefa].filter((escolha) => escolha.provider === provedor).map(({ model }) => model)].map((modelo) => [modelo.id, modelo])).values()].map((modelo) => [
          `${provedor}:${modelo.id}`,
          `${modelo.name}, ${keys[provedor]?.free || modelo.input + modelo.output === 0 ? "sem custo" : aproximado(typicalCost(tarefa, modelo))}`,
        ]),
      ),
    ]),
  );
}

export function Painel({
  conexoes,
  bloqueados,
  reddit,
  escrita,
  hospedagem,
  agentes,
  skills,
  endereco,
  rede,
  agora,
}: {
  conexoes: Connections;
  bloqueados: readonly string[];
  reddit: boolean;
  escrita: Writing;
  hospedagem: HostView;
  agentes: readonly AgentKeyView[];
  skills: readonly ImportedView[];
  /** Por onde um agente chega ao MiraVagas. */
  endereco: string;
  rede: EstadoDaRede;
  agora: string;
}) {
  const { keys, chains, capCents, spentTodayMicroUsd, quarantine } = conexoes;
  const fora = Object.fromEntries(Object.entries(quarantine).map(([codigo, ate]) => [codigo, duration(Date.parse(ate) - Date.parse(agora))]));
  const linhas = PROVIDERS.filter((provedor) => provedor !== "custom").map((provedor: Provider): LinhaDeChave => {
    const { name, family, keysUrl } = CATALOG[provedor];
    const chave = keys[provedor];
    return { provedor, nome: name, familia: family, ondePegar: keysUrl, chave: chave && { ...chave, quando: age(chave.checkedAt, agora) } };
  });
  const { custom } = keys;

  return (
    <div className="flex flex-1 flex-col mesa:h-full">
      <Moldura
        contexto="Vale para o MiraVagas inteiro"
        titulo="Conexões"
        resumo={<Resumo conexoes={conexoes} />}
        className="w-full max-w-300"
      />
      <Abas
        abas={[
          {
            id: "ia",
            rotulo: "IA e custos",
            grupos: ["chaves", "modelos", "estilo", "teto"],
            conteudo: (
              <>
                <Grupo
                  id="chaves"
                  titulo="Chaves de IA"
                  texto="Uma já basta. Ela fica cifrada neste computador e só é enviada ao próprio provedor."
                >
                  <Chaves linhas={linhas} proprio={custom && { ...custom, quando: age(custom.checkedAt, agora) }} />
                </Grupo>
                <Grupo id="modelos" titulo="Modelos" texto="Quem faz cada trabalho e quem assume se ele falhar. O MiraVagas espera um pouco, tenta de novo e só então passa para o próximo.">
                  <div className="grid gap-8">
                    <Modelo
                      tarefa="extraction"
                      rotulo="Ler currículo e ajustar a busca"
                      ajuda="Valor aproximado por currículo."
                      grupos={modelosLigados("extraction", conexoes)}
                      ordem={chains.extraction.map(codeOf)}
                      fora={fora}
                      aberto={keys.nvidia !== null}
                    />
                    <Modelo
                      tarefa="triage"
                      rotulo="Dar nota a vagas e freelas"
                      ajuda="Valor aproximado a cada 100 anúncios."
                      grupos={modelosLigados("triage", conexoes)}
                      ordem={chains.triage.map(codeOf)}
                      fora={fora}
                      aberto={keys.nvidia !== null}
                    />
                    <Modelo
                      tarefa="material"
                      rotulo="Escrever currículo e proposta"
                      ajuda="Valor aproximado por texto."
                      grupos={modelosLigados("material", conexoes)}
                      ordem={chains.material.map(codeOf)}
                      fora={fora}
                      aberto={keys.nvidia !== null}
                    />
                  </div>
                </Grupo>
                <Grupo id="estilo" titulo="Estilo da sua IA" texto="Vale para todo currículo, proposta e dossiê que ela escrever.">
                  <Escrita escrita={escrita} />
                </Grupo>
                <Grupo id="teto" titulo="Teto por dia" texto="Quando o gasto chega nele, o MiraVagas para de usar IA até a meia-noite. Zero pausa tudo.">
                  <Teto valor={capCents / 100} texto={capCents === 0 ? "IA pausada" : `${dolar(capCents / 100)} por dia`} gasto={cost(spentTodayMicroUsd / 1_000_000)} />
                </Grupo>
              </>
            ),
          },
          {
            id: "fontes",
            rotulo: "Fontes e publicação",
            grupos: ["reddit", "lista-negra", "cloudflare"],
            conteudo: (
              <>
                <Grupo
                  id="reddit"
                  titulo="Reddit"
                  texto="Opcional. O MiraVagas já tenta ler os grupos de freela pelo caminho público, que a Reddit costuma limitar. Com um acesso seu, ele usa a API oficial."
                >
                  <Reddit ligada={reddit} />
                </Grupo>
                <Grupo id="lista-negra" titulo="Lista negra de empresas" texto="O que é destas empresas e domínios não aparece em nenhum perfil.">
                  <ListaNegra itens={bloqueados} />
                </Grupo>
                <Grupo
                  id="cloudflare"
                  titulo="Cloudflare"
                  texto="Opcional. Põe os dossiês em um endereço público da sua conta, no plano grátis. Tirar do ar ou apagar um dossiê, em Material, tira a página."
                >
                  <Cloudflare ligacao={hospedagem} />
                </Grupo>
              </>
            ),
          },
          {
            id: "agentes",
            rotulo: "Agentes e acesso",
            grupos: ["agentes", "skills", "rede"],
            conteudo: (
              <>
                <Grupo
                  id="agentes"
                  titulo="Agentes"
                  texto="Opcional. Cada chave deixa um agente, como o Claude Code, consultar o radar, trazer vagas e preparar rascunhos por você. O que ele gastar por conta própria aparece em Evals e custos."
                >
                  <Agentes agentes={agentes.map((agente) => ({ ...agente, quando: agente.lastUsedAt && age(agente.lastUsedAt, agora) }))} endereco={endereco} />
                </Grupo>
                <Grupo id="skills" titulo="Skills do GitHub" texto="Opcional. Roteiros de trabalho, em arquivos SKILL.md, para o agente que você ligar. O MiraVagas já traz os dele, e a IA do MiraVagas não lê estes.">
                  <Skills skills={skills} />
                </Grupo>
                <Grupo id="rede" titulo="Celular e rede" texto="Opcional. Com uma senha, o MiraVagas abre também nos outros aparelhos da sua rede.">
                  <Rede rede={rede} />
                </Grupo>
              </>
            ),
          },
        ]}
      />
    </div>
  );
}
