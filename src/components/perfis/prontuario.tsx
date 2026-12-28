"use client";

import { useState } from "react";
import { deleteProfileAction } from "@/app/(app)/perfis/actions";
import { integer } from "@/lib/format";
import type { Vote } from "@/lib/opportunities/feedback";
import type { ProfileRecord } from "@/lib/profiles/types";
import { botao } from "../botao";
import { Apagar, Campo } from "../formulario";
import { Fatos } from "./fatos";
import { Falta, Identidade, Parte } from "./identidade";

/** Acima disto o texto abre cortado. */
const LINHAS = 12;

function Curriculo({ perfil }: { perfil: ProfileRecord }) {
  const [inteiro, setInteiro] = useState(false);
  const texto = perfil.baseResume;
  const longo = texto !== null && (texto.split("\n").length > LINHAS || texto.length > 1_000);
  return (
    <Parte
      perfil={perfil}
      secao="resume"
      titulo="Currículo base"
      editar="Editar currículo base"
      nivel="h2"
      campos={
        <Campo nome="baseResume" rotulo="Texto do currículo" ajuda="Cole o texto inteiro. Serve de base; o que vale como prova são os fatos acima.">
          {(atributos) => (
            <textarea {...atributos} rows={12} defaultValue={texto ?? ""} className="campo max-h-160 min-h-80 max-w-[80ch]" />
          )}
        </Campo>
      }
    >
      {texto ? (
        <>
          <p className={`mt-1 max-w-[66ch] whitespace-pre-line text-tinta-2 wrap-anywhere ${longo && !inteiro ? "line-clamp-12" : ""}`}>
            {texto}
          </p>
          {longo && (
            <button type="button" aria-expanded={inteiro} onClick={() => setInteiro(!inteiro)} className={botao("linha", "mt-4")}>
              {inteiro ? "Mostrar menos" : "Mostrar tudo"}
            </button>
          )}
        </>
      ) : (
        <p className="mt-1">
          <Falta>Nenhum texto. Cole aqui o currículo que você já usa.</Falta>
        </p>
      )}
    </Parte>
  );
}

const contar = (total: number, um: string, varios: string) => (total === 0 ? null : `${integer(total)} ${total === 1 ? um : varios}`);

function avisoDeApagar({ name, facts, attached }: ProfileRecord): string {
  const partes = [
    contar(facts.length, "fato", "fatos"),
    contar(attached.opportunities, "vaga ou freela", "vagas e freelas"),
    contar(attached.materials, "currículo ou proposta", "currículos e propostas"),
  ].filter((parte) => parte !== null);
  const junto = new Intl.ListFormat("pt-BR").format(partes);
  return `Apagar ${name}${junto && ` e, junto, ${junto}`}? Não dá para desfazer.`;
}

/** Identidade fixa à esquerda e o banco de fatos em capítulos à direita (DESIGN.md, 6.2). */
export function Prontuario({
  perfil,
  ativo,
  votos,
  leitor,
  agora,
}: {
  perfil: ProfileRecord;
  ativo: boolean;
  votos: readonly Vote[];
  /** Quem lê currículo hoje, ou `null` sem chave em Conexões. */
  leitor: string | null;
  agora: string;
}) {
  return (
    <div className="group/prontuario grid max-w-300 grid-cols-[minmax(0,1fr)] gap-2 p-2 larga:grid-cols-[minmax(19rem,3fr)_minmax(0,9fr)]">
      {/* Presa pelo fim, com a altura da folha no mínimo: curta, fica parada; comprida, rola até o fim e para, sem corte. */}
      <div className="rounded-folha bg-superficie p-4 shadow-contorno mesa:p-6 larga:sticky larga:bottom-2 larga:min-h-[calc(100cqh-1rem)] larga:self-end">
        <Identidade perfil={perfil} ativo={ativo} votos={votos} temIA={leitor !== null} />
      </div>
      <div className="rounded-folha bg-superficie p-4 shadow-contorno mesa:p-6 larga:min-h-[calc(100cqh-1rem)]">
        <div className="@container grid gap-12">
          <Fatos perfil={perfil} ativo={ativo} leitor={leitor} agora={agora} />
          <Curriculo perfil={perfil} />
          <div className="border-t border-linha pt-6">
            <Apagar rotulo="Apagar perfil" aviso={avisoDeApagar(perfil)} apagar={() => deleteProfileAction(perfil.id)} />
          </div>
        </div>
      </div>
    </div>
  );
}
