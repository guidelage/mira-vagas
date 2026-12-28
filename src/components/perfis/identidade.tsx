"use client";

import { useId, useState, type ReactNode } from "react";
import { saveProfileAction } from "@/app/(app)/perfis/actions";
import { money } from "@/lib/format";
import type { Vote } from "@/lib/opportunities/feedback";
import type { Amount, Currency, ProfileRecord, Section } from "@/lib/profiles/types";
import { BotaoIcone, Campo, Formulario, Marcacoes, Seletor, useEdicao } from "../formulario";
import { Ativar } from "./ativar";
import { Foco } from "./foco";
import { BotaoAjustar } from "./ajustar";
import { Aprendido } from "./aprendido";
import { IDADES, MODALIDADES, MOEDAS, SIMBOLOS, VINCULOS } from "./rotulos";

/** Uma parte do prontuário: lê-se primeiro e corrige-se onde está. */
export function Parte({
  perfil,
  secao,
  titulo,
  editar,
  nivel: Titulo = "h3",
  campos,
  children,
}: {
  perfil: ProfileRecord;
  secao: Section;
  titulo: string;
  editar: string;
  nivel?: "h2" | "h3";
  campos: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  const { aberta, abrir, fechar, refBotao } = useEdicao();
  return (
    <section aria-labelledby={id}>
      <div className="flex min-h-10 items-start gap-2">
        <Titulo id={id} className={`min-w-0 flex-1 pt-2 wrap-anywhere ${Titulo === "h2" ? "text-nota" : "text-secao"}`}>
          {titulo}
        </Titulo>
        {!aberta && <BotaoIcone ref={refBotao} rotulo={editar} onClick={abrir} />}
      </div>
      {aberta ? (
        <Formulario
          rotulo={editar}
          gravar={(dados) => saveProfileAction(perfil.id, secao, dados)}
          aoGravar={fechar}
          aoCancelar={fechar}
          className="mt-4"
        >
          {campos}
        </Formulario>
      ) : (
        children
      )}
    </section>
  );
}

function Linha({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[6rem_minmax(0,1fr)] gap-2 py-1">
      <dt className="pt-0.5 text-meta text-tinta-3">{rotulo}</dt>
      <dd className="wrap-anywhere">{children}</dd>
    </div>
  );
}

/** "CLT, PJ, temporário": depois do primeiro, só sigla fica em maiúscula. */
function juntar<T extends string>(codigos: readonly T[], rotulos: Record<T, string>, vazio: string) {
  if (codigos.length === 0) return <Falta>{vazio}</Falta>;
  return codigos
    .map((codigo) => rotulos[codigo])
    .map((texto, i) => (i === 0 || texto === texto.toUpperCase() ? texto : texto.toLowerCase()))
    .join(", ");
}

export function Falta({ children }: { children: ReactNode }) {
  return <span className="text-tinta-3">{children}</span>;
}

const minimo = (valor: Amount | null, periodo: string) => (valor ? `${money(valor)} ${periodo}` : <Falta>sem mínimo</Falta>);

export function CamposIdentidade({ nome, resumo }: { nome?: string; resumo?: string | null }) {
  return (
    <>
      <Campo nome="name" rotulo="Nome do perfil" ajuda="Como ele aparece no menu. Ex.: Enfermagem, Auditoria, Engenharia de IA.">
        {(atributos) => <input {...atributos} required autoComplete="off" defaultValue={nome} className="campo" />}
      </Campo>
      <Campo nome="headline" rotulo="O que você faz" ajuda="Uma frase, com a sua área e o seu foco.">
        {(atributos) => <textarea {...atributos} rows={2} defaultValue={resumo ?? ""} className="campo" />}
      </Campo>
    </>
  );
}

function CampoValor({
  nome,
  rotulo,
  valor,
  padrao,
}: {
  nome: "salary" | "hourlyRate";
  rotulo: string;
  valor: Amount | null;
  padrao: Currency;
}) {
  return (
    <Campo nome={nome} rotulo={rotulo}>
      {(atributos) => (
        <div className="grid grid-cols-[minmax(0,1fr)_5.5rem] gap-2">
          <input
            {...atributos}
            inputMode="decimal"
            autoComplete="off"
            defaultValue={valor?.amount.toLocaleString("pt-BR", { minimumFractionDigits: Number.isInteger(valor.amount) ? 0 : 2 })}
            className="campo"
          />
          {/* Sem valor salvo, a moeda acompanha a padrão. */}
          <Seletor
            key={valor ? "salva" : padrao}
            name={`${nome}Currency`}
            aria-label={`Moeda: ${rotulo.toLowerCase()}`}
            opcoes={SIMBOLOS}
            defaultValue={valor?.currency ?? padrao}
          />
        </div>
      )}
    </Campo>
  );
}

function CamposCondicoes({ perfil }: { perfil: ProfileRecord }) {
  const [padrao, setPadrao] = useState(perfil.defaultCurrency);
  return (
    <>
      {perfil.focus !== "gig" && (
        <Marcacoes nome="regimes" legenda="Vínculo" ajuda="Nenhum marcado aceita qualquer um." opcoes={VINCULOS} marcadas={perfil.regimes} />
      )}
      <Marcacoes nome="workModes" legenda="Modalidade" opcoes={MODALIDADES} marcadas={perfil.workModes} />
      <Campo nome="location" rotulo="Local" ajuda="Só conta para híbrido e presencial.">
        {(atributos) => <input {...atributos} autoComplete="off" defaultValue={perfil.location ?? ""} className="campo" />}
      </Campo>
      <Campo nome="defaultCurrency" rotulo="Moeda padrão" ajuda="Vale para anúncio que não diz a moeda.">
        {(atributos) => (
          <Seletor {...atributos} opcoes={MOEDAS} defaultValue={padrao} onChange={(moeda) => setPadrao(moeda as Currency)} />
        )}
      </Campo>
      {perfil.focus !== "gig" && <CampoValor nome="salary" rotulo="Salário mínimo por mês" valor={perfil.salary} padrao={padrao} />}
      {perfil.focus !== "job" && <CampoValor nome="hourlyRate" rotulo="Valor mínimo por hora" valor={perfil.hourlyRate} padrao={padrao} />}
    </>
  );
}

function CampoLista({ nome, rotulo, ajuda, itens }: { nome: string; rotulo: string; ajuda: string; itens: readonly string[] }) {
  return (
    <Campo nome={nome} rotulo={rotulo} ajuda={ajuda}>
      {(atributos) => <textarea {...atributos} rows={3} defaultValue={itens.join("\n")} className="campo max-h-80" />}
    </Campo>
  );
}

function Lista({ rotulo, itens, vazio }: { rotulo: string; itens: readonly string[]; vazio: string }) {
  return (
    <div className="mt-4 first:mt-2">
      <h4 className="text-meta text-tinta-3">{rotulo}</h4>
      {itens.length === 0 ? (
        <p className="text-tinta-3">{vazio}</p>
      ) : (
        <ul className="grid gap-1">
          {itens.map((item) => (
            <li key={item} className="wrap-anywhere">
              {item}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function Identidade({ perfil, ativo, votos, temIA }: { perfil: ProfileRecord; ativo: boolean; votos: readonly Vote[]; temIA: boolean }) {
  return (
    <div className="grid gap-6">
      <Parte
        perfil={perfil}
        secao="identity"
        titulo={perfil.name}
        editar="Editar nome e descrição"
        nivel="h2"
        campos={<CamposIdentidade nome={perfil.name} resumo={perfil.headline} />}
      >
        <p className="mt-1 text-tinta-2 wrap-anywhere">{perfil.headline ?? <Falta>Sem descrição</Falta>}</p>
        <Foco perfil={perfil} />
        <Ativar perfil={perfil} ativo={ativo} />
        <BotaoAjustar perfilId={perfil.id} perfil={perfil} temIA={temIA} />
      </Parte>

      <div className="border-t border-linha pt-4">
        <Parte perfil={perfil} secao="terms" titulo="Condições" editar="Editar condições" campos={<CamposCondicoes perfil={perfil} />}>
          <dl className="mt-1">
            {perfil.focus !== "gig" && <Linha rotulo="Vínculo">{juntar(perfil.regimes, VINCULOS, "qualquer um")}</Linha>}
            <Linha rotulo="Modalidade">{juntar(perfil.workModes, MODALIDADES, "qualquer uma")}</Linha>
            <Linha rotulo="Local">{perfil.location ?? <Falta>não informado</Falta>}</Linha>
            {perfil.focus !== "gig" && <Linha rotulo="Salário">{minimo(perfil.salary, "por\u00a0mês")}</Linha>}
            {perfil.focus !== "job" && <Linha rotulo="Hora">{minimo(perfil.hourlyRate, "por\u00a0hora")}</Linha>}
            <Linha rotulo="Moeda padrão">{MOEDAS[perfil.defaultCurrency]}</Linha>
          </dl>
        </Parte>
      </div>

      <div id="busca" className="scroll-mt-4 border-t border-linha pt-4">
        <Parte
          perfil={perfil}
          secao="search"
          titulo="Busca"
          editar="Editar busca"
          campos={
            <>
              <CampoLista
                nome="searchQueries"
                rotulo="Termos de busca"
                ajuda="Os cargos e serviços como aparecem nos anúncios. Um por linha ou separados por vírgula."
                itens={perfil.searchQueries}
              />
              <CampoLista
                nome="skills"
                rotulo="Habilidades"
                ajuda="Ferramentas, técnicas e idiomas. Um por linha ou separados por vírgula."
                itens={perfil.skills}
              />
              <CampoLista
                nome="dealbreakers"
                rotulo="O que descarta"
                ajuda="O que você não aceita de jeito nenhum. Um por linha."
                itens={perfil.dealbreakers}
              />
              <Campo nome="maxAge" rotulo="Publicadas há no máximo" ajuda="O que passar disto não entra na coleta nem gasta IA.">
                {(atributos) => <Seletor {...atributos} opcoes={IDADES} defaultValue={perfil.maxAgeDays === null ? "none" : `d${perfil.maxAgeDays}`} />}
              </Campo>
            </>
          }
        >
          <Lista rotulo="Termos" itens={perfil.searchQueries} vazio="Nenhum termo. A coleta procura por eles." />
          <div className="mt-4">
            <h4 className="text-meta text-tinta-3">Habilidades</h4>
            <p className="wrap-anywhere">{perfil.skills.join(", ") || <Falta>Nenhuma habilidade</Falta>}</p>
          </div>
          <Lista rotulo="O que descarta" itens={perfil.dealbreakers} vazio="Nada definido" />
          <div className="mt-4">
            <h4 className="text-meta text-tinta-3">Publicadas há no máximo</h4>
            <p>{perfil.maxAgeDays === null ? "Sem limite" : `${perfil.maxAgeDays} dias`}</p>
          </div>
        </Parte>
      </div>

      <Aprendido perfil={perfil} votos={votos} />
    </div>
  );
}
