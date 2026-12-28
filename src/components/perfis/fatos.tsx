"use client";

import { Check, CheckCheck, CircleDashed, Plus } from "lucide-react";
import { useState, useTransition } from "react";
import { addFactAction, deleteFactAction, saveFactAction, verifyFactAction, verifyFactsAction } from "@/app/(app)/perfis/actions";
import { dayMonthYear } from "@/lib/format";
import { formatMonth, formatPeriod } from "@/lib/profiles/period";
import type { Fact, FactCategory, ProfileRecord } from "@/lib/profiles/types";
import { botao } from "../botao";
import { Apagar, BotaoIcone, Campo, Formulario, Seletor, useEdicao, type Resposta } from "../formulario";
import { DoCurriculo } from "./do-curriculo";
import { ADICIONAR, CAPITULOS, EXEMPLOS, PEDE_METRICA } from "./rotulos";

/** O botão cheio da tela. Com um formulário aberto, quem decide é o "Salvar" dele. */
const DECISAO = botao(
  "acao",
  "group-has-[form]/prontuario:border group-has-[form]/prontuario:border-linha-forte group-has-[form]/prontuario:bg-superficie group-has-[form]/prontuario:text-tinta",
);

function CamposFato({ fato, capitulo }: { fato?: Fact; capitulo: FactCategory }) {
  const [categoria, setCategoria] = useState(capitulo);
  const exemplo = EXEMPLOS[categoria];
  return (
    <>
      <Campo nome="category" rotulo="Capítulo" className="@xl:col-span-3">
        {(atributos) => (
          <Seletor
            {...atributos}
            opcoes={CAPITULOS}
            defaultValue={categoria}
            onChange={(valor) => setCategoria(valor as FactCategory)}
          />
        )}
      </Campo>
      <Campo nome="claim" rotulo="Fato" ajuda={`O que você sabe, fez ou tem. Ex.: ${exemplo.fato}.`} className="@xl:col-span-6">
        {(atributos) => <input {...atributos} required autoComplete="off" defaultValue={fato?.claim} className="campo" />}
      </Campo>
      <Campo
        nome="detail"
        rotulo="Evidência"
        ajuda={`O que prova o fato: tempo, quantidade, registro ou resultado. Ex.: ${exemplo.evidencia}.`}
        className="@xl:col-span-6"
      >
        {(atributos) => <textarea {...atributos} required rows={2} defaultValue={fato?.detail} className="campo" />}
      </Campo>
      <Campo nome="metric" rotulo="Métrica" ajuda={`O número que o currículo pode citar. Ex.: ${exemplo.metrica}.`} className="@xl:col-span-3">
        {(atributos) => <input {...atributos} autoComplete="off" defaultValue={fato?.metric ?? ""} className="campo" />}
      </Campo>
      <Campo nome="organization" rotulo="Onde aconteceu" ajuda="Empresa, cliente, escola ou órgão." className="@xl:col-span-3">
        {(atributos) => <input {...atributos} autoComplete="off" defaultValue={fato?.organization ?? ""} className="campo" />}
      </Campo>
      <Campo nome="start" rotulo="Início" ajuda="Como 2019 ou 03/2019." className="@xl:col-span-2">
        {(atributos) => (
          <input {...atributos} autoComplete="off" defaultValue={fato?.start ? formatMonth(fato.start) : ""} className="campo" />
        )}
      </Campo>
      <Campo nome="end" rotulo="Fim" ajuda="Vazio se continua até hoje." className="@xl:col-span-2">
        {(atributos) => (
          <input {...atributos} autoComplete="off" defaultValue={fato?.end ? formatMonth(fato.end) : ""} className="campo" />
        )}
      </Campo>
      <Campo nome="origin" rotulo="Onde conferir" ajuda="Link ou documento, como carteira de trabalho ou diploma." className="@xl:col-span-6">
        {(atributos) => <input {...atributos} autoComplete="off" defaultValue={fato?.origin ?? ""} className="campo" />}
      </Campo>
    </>
  );
}

const GRADE_FORMULARIO = "@xl:grid-cols-6 border-t border-linha py-6";

function NovoFato({ perfil, capitulo, fechar }: { perfil: ProfileRecord; capitulo: FactCategory; fechar: () => void }) {
  return (
    <Formulario
      rotulo="Novo fato"
      gravar={(dados) => addFactAction(perfil.id, dados)}
      aoGravar={fechar}
      aoCancelar={fechar}
      textoGravar="Salvar fato"
      className={GRADE_FORMULARIO}
    >
      <CamposFato capitulo={capitulo} />
    </Formulario>
  );
}

function Origem({ origem }: { origem: string | null }) {
  if (!origem) return <>sem comprovante</>;
  if (!/^https?:\/\//i.test(origem)) return <>{origem}</>;
  return (
    <a href={origem} target="_blank" rel="noreferrer" className="text-acao underline underline-offset-2 wrap-anywhere">
      {origem.replace(/^https?:\/\/(www\.)?/i, "")}
    </a>
  );
}

function Confirmar({ fato }: { fato: Fact }) {
  const [falhou, setFalhou] = useState(false);
  const [gravando, iniciar] = useTransition();
  return (
    <>
      <button
        type="button"
        aria-busy={gravando}
        onClick={() => {
          setFalhou(false);
          iniciar(async () => {
            try {
              await verifyFactAction(fato.id);
              document.getElementById(`editar-${fato.id}`)?.focus();
            } catch {
              setFalhou(true);
            }
          });
        }}
        className={botao("linha", "mt-2")}
      >
        Confirmar fato
        <span className="sr-only">: {fato.claim}</span>
      </button>
      <p role="alert" className="text-meta text-erro not-empty:pt-1">
        {falhou && "O fato não foi confirmado. Tente de novo."}
      </p>
    </>
  );
}

function LinhaDeFato({ fato, agora }: { fato: Fact; agora: string }) {
  const { aberta, abrir, fechar, refBotao } = useEdicao();
  if (aberta) {
    return (
      <li>
        <Formulario
          rotulo={`Editar ${fato.claim}`}
          gravar={(dados): Promise<Resposta> => saveFactAction(fato.id, dados)}
          aoGravar={fechar}
          aoCancelar={fechar}
          textoGravar="Salvar fato"
          className={GRADE_FORMULARIO}
          extra={
            <div className="ml-auto">
              <Apagar
                rotulo="Apagar fato"
                aviso="O fato sai do prontuário e não volta."
                apagar={() => deleteFactAction(fato.id)}
                aoApagar={() => document.getElementById(ADICIONAR)?.focus()}
              />
            </div>
          }
        >
          <CamposFato fato={fato} capitulo={fato.category} />
        </Formulario>
      </li>
    );
  }
  const contexto = [fato.organization, formatPeriod(fato.start, fato.end)].filter(Boolean).join(", ");
  return (
    <li className="relative grid gap-x-6 gap-y-1 border-t border-linha py-3 pr-12 @2xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)_minmax(0,3fr)]">
      <div>
        <p className="font-semibold wrap-anywhere">{fato.claim}</p>
        {contexto && <p className="text-meta text-tinta-2 wrap-anywhere">{contexto}</p>}
      </div>
      <div>
        <p className="wrap-anywhere">{fato.detail}</p>
        <p className="flex gap-1 text-meta text-tinta-3">
          {fato.verifiedAt ? (
            <Check size={16} className="mt-0.5 text-ok" />
          ) : (
            <CircleDashed size={16} className="mt-0.5 text-alerta" />
          )}
          <span className="min-w-0">
            {fato.verifiedAt ? `Conferido em ${dayMonthYear(fato.verifiedAt, agora)}` : <span className="text-alerta">Falta conferir</span>}
            <span className="block wrap-anywhere">
              <Origem origem={fato.origin} />
            </span>
          </span>
        </p>
        {!fato.verifiedAt && <Confirmar fato={fato} />}
      </div>
      <p className={`wrap-anywhere @2xl:text-right ${fato.metric ? "font-semibold" : "text-tinta-3"}`}>
        {fato.metric ?? (PEDE_METRICA.has(fato.category) && "sem métrica")}
      </p>
      <BotaoIcone
        ref={refBotao}
        rotulo={`Editar ${fato.claim}`}
        onClick={abrir}
        id={`editar-${fato.id}`}
        className="absolute! top-1 right-0"
      />
    </li>
  );
}

function Capitulo({ perfil, capitulo, fatos, agora }: { perfil: ProfileRecord; capitulo: FactCategory; fatos: readonly Fact[]; agora: string }) {
  const { aberta, abrir, fechar, refBotao } = useEdicao();
  const id = `capitulo-${capitulo}`;
  return (
    <section aria-labelledby={id}>
      <div className="flex min-h-10 items-center gap-2">
        <h3 id={id} className="text-secao">
          {CAPITULOS[capitulo]}
        </h3>
        <span className="flex-1 text-meta text-tinta-3">{fatos.length}</span>
        {!aberta && (
          <BotaoIcone ref={refBotao} rotulo={`Adicionar em ${CAPITULOS[capitulo]}`} onClick={abrir}>
            <Plus size={16} />
          </BotaoIcone>
        )}
      </div>
      <ul className="border-b border-linha">
        {fatos.map((fato) => (
          <LinhaDeFato key={fato.id} fato={fato} agora={agora} />
        ))}
        {aberta && (
          <li>
            <NovoFato perfil={perfil} capitulo={capitulo} fechar={fechar} />
          </li>
        )}
      </ul>
    </section>
  );
}

function ConfirmarTodos({ perfil, ids, destaque }: { perfil: ProfileRecord; ids: readonly string[]; destaque: boolean }) {
  const [falhou, setFalhou] = useState(false);
  const [gravando, iniciar] = useTransition();

  function confirmar() {
    if (gravando) return;
    setFalhou(false);
    iniciar(async () => {
      try {
        await verifyFactsAction(perfil.id, [...ids]);
        document.getElementById(ADICIONAR)?.focus();
      } catch {
        setFalhou(true);
      }
    });
  }

  return (
    <>
      <button type="button" aria-busy={gravando} onClick={confirmar} className={destaque ? DECISAO : botao("linha")}>
        <CheckCheck size={16} />
        Confirmar todos
      </button>
      <p role="alert" className="order-last basis-full text-meta text-erro empty:hidden">
        {falhou && "Os fatos não foram confirmados. Tente de novo."}
      </p>
    </>
  );
}

function introducao(total: number, aConferir: number): string {
  if (total === 0) return "Nenhum fato ainda. Comece por um registro, um emprego ou um trabalho entregue que dê para comprovar.";
  if (aConferir === 0) return "O currículo e a proposta só afirmam o que está aqui.";
  return "Passe os olhos e corrija o que estiver errado. Só o que for confirmado entra no currículo e na proposta.";
}

export function Fatos({
  perfil,
  ativo,
  leitor,
  agora,
}: {
  perfil: ProfileRecord;
  ativo: boolean;
  leitor: string | null;
  agora: string;
}) {
  const { aberta, abrir, fechar, refBotao } = useEdicao();
  const aConferir = perfil.facts.filter((fato) => !fato.verifiedAt).map((fato) => fato.id);
  const doCurriculo = perfil.facts.length === 0 && perfil.baseResume !== null;
  const capitulos = (Object.keys(CAPITULOS) as FactCategory[])
    .map((capitulo) => ({ capitulo, fatos: perfil.facts.filter((fato) => fato.category === capitulo) }))
    .filter(({ fatos }) => fatos.length > 0);
  return (
    <section aria-labelledby="banco-de-fatos">
      <div className="flex min-h-10 flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <h2 id="banco-de-fatos" className="text-nota">
          Banco de fatos
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          {aConferir.length > 0 && <ConfirmarTodos perfil={perfil} ids={aConferir} destaque={ativo} />}
          {!aberta && (
            <button
              ref={refBotao}
              id={ADICIONAR}
              type="button"
              onClick={abrir}
              className={ativo && aConferir.length === 0 && !doCurriculo ? DECISAO : botao("linha")}
            >
              <Plus size={16} />
              Adicionar fato
            </button>
          )}
        </div>
      </div>
      {doCurriculo ? (
        <DoCurriculo perfil={perfil} leitor={leitor} botaoCheio={ativo ? DECISAO : botao("linha")} />
      ) : (
        <p className="mt-1 max-w-[66ch] text-tinta-2">{introducao(perfil.facts.length, aConferir.length)}</p>
      )}
      {aberta && (
        <div className="mt-4 border-b border-linha">
          <NovoFato perfil={perfil} capitulo="experience" fechar={fechar} />
        </div>
      )}
      <div className="mt-6 grid gap-8 empty:hidden">
        {capitulos.map(({ capitulo, fatos }) => (
          <Capitulo key={capitulo} perfil={perfil} capitulo={capitulo} fatos={fatos} agora={agora} />
        ))}
      </div>
    </section>
  );
}
