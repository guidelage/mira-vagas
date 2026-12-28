"use client";

import { Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createAgentKeyAction, removeAgentKeyAction } from "@/app/(app)/conexoes/actions";
import type { AgentKeyView, AgentLevel } from "@/lib/api/keys";
import { integer } from "@/lib/format";
import { botao } from "../botao";
import { Apagar, Campo, Formulario, Seletor, useEdicao } from "../formulario";
import { Comando } from "./comando";

const NIVEIS: Record<AgentLevel, string> = { work: "Consulta e trabalha", read: "Só consulta" };

export type LinhaDeAgente = AgentKeyView & { quando: string | null };

/** A chave inteira só existe aqui e agora. */
function Nova({ chave, endereco, fechar }: { chave: string; endereco: string; fechar: () => void }) {
  const aviso = useRef<HTMLElement>(null);
  // O formulário que tinha o foco sumiu: ele vem para cá, e o leitor de tela anuncia.
  useEffect(() => aviso.current?.focus(), []);
  return (
    <section ref={aviso} tabIndex={-1} aria-label="Chave criada" className="grid gap-4 outline-none">
      <p>
        <strong className="font-semibold">Guarde a chave agora.</strong> Ela não aparece de novo.
      </p>
      <Comando rotulo="Chave" texto={chave} />
      <Comando rotulo="Para ligar no Claude Code, rode no terminal" texto={`claude mcp add --transport http miravagas ${endereco}/api/mcp --header "Authorization: Bearer ${chave}"`} />
      <div>
        <button type="button" onClick={fechar} className={botao("linha")}>
          Já guardei
        </button>
      </div>
    </section>
  );
}

export function Agentes({ agentes, endereco }: { agentes: readonly LinhaDeAgente[]; endereco: string }) {
  const { aberta, abrir, fechar, refBotao } = useEdicao();
  const [chave, setChave] = useState<string | null>(null);
  return (
    <div className="grid gap-4">
      {agentes.length > 0 && (
        <ul>
          {agentes.map(({ id, name, level, prefix, calls, quando }) => (
            <li key={id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-linha pb-3 not-first:border-t not-first:pt-3">
              <div className="min-w-0 flex-1 basis-64">
                <p className="font-semibold wrap-anywhere">{name}</p>
                <p className="text-meta text-tinta-2">
                  {NIVEIS[level]}. {quando ? `${integer(calls)} ${calls === 1 ? "chamada" : "chamadas"}, a última ${quando}.` : "Ainda não foi usada."}{" "}
                  <span className="font-mono text-tinta-3">{prefix}…</span>
                </p>
              </div>
              <Apagar
                rotulo="Remover"
                alvo={name}
                aviso="Quem usa esta chave perde o acesso na próxima chamada. O que já foi feito e o custo informado continuam."
                apagar={() => removeAgentKeyAction(id)}
                aoApagar={() => refBotao.current?.focus()}
              />
            </li>
          ))}
        </ul>
      )}
      {chave ? (
        <Nova chave={chave} endereco={endereco} fechar={() => setChave(null)} />
      ) : aberta ? (
        <Formulario
          rotulo="Criar chave de agente"
          gravar={createAgentKeyAction}
          aoGravar={({ id }) => {
            setChave(id ?? null);
            fechar();
          }}
          aoCancelar={fechar}
          textoGravar="Criar chave"
          variante="linha"
          className="@xl:grid-cols-2"
        >
          <Campo nome="name" rotulo="Quem vai usar" ajuda="Este nome assina o que ele trouxer e gastar.">
            {(atributos) => <input {...atributos} required maxLength={40} autoComplete="off" placeholder="Claude Code" className="campo" />}
          </Campo>
          <Campo nome="level" rotulo="O que pode fazer" ajuda="Quem trabalha também coleta, pede nota e rascunho e move na Esteira. Nenhuma chave apaga, envia ou aprova.">
            {(atributos) => <Seletor {...atributos} opcoes={NIVEIS} />}
          </Campo>
        </Formulario>
      ) : (
        <div>
          <button ref={refBotao} type="button" onClick={abrir} className={botao("linha")}>
            <Plus size={16} />
            Criar chave
          </button>
        </div>
      )}
    </div>
  );
}
