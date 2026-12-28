"use client";

import { ThumbsDown, ThumbsUp, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useOptimistic, useRef, useState, useTransition, type FormEvent } from "react";
import { editRuleAction, forgetAction, saveVerdictAction } from "@/app/(app)/actions";
import { dayAndMonth, integer, money, typedAmount } from "@/lib/format";
import type { Vote } from "@/lib/opportunities/feedback";
import { LEVEL_NAMES, ownSearches, type LearnedRule } from "@/lib/profiles/learned";
import type { ProfileRecord } from "@/lib/profiles/types";
import { PilhaDeAvisos } from "../affect/avisos";
import { botao } from "../botao";
import { BotaoIcone, Campo, Formulario, Seletor, useEdicao } from "../formulario";
import { MOTIVOS, textoDaRegra, textoDoConflito, TIRAR_E_BLOQUEAR } from "./rotulos";

const GRUPOS: { titulo: string; tipos: readonly LearnedRule["kind"][] }[] = [
  { titulo: "Termos bloqueados", tipos: ["term"] },
  { titulo: "Valor mínimo", tipos: ["floor"] },
  { titulo: "Níveis excluídos, estágio incluído", tipos: ["level"] },
  { titulo: "Lugares e modalidade", tipos: ["place", "remote"] },
  { titulo: "Empresas na lista negra", tipos: ["company"] },
];
const maiuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1);

/** O que mais a regra mudou no perfil, e que volta se ela sair. */
function efeito(regra: LearnedRule): string | null {
  if (regra.kind === "term" && regra.removed?.length) return `Tirou da busca: ${regra.removed.map(({ query }) => query).join(", ")}`;
  if (regra.kind === "floor") return regra.before ? `Antes era ${money({ amount: regra.before.cents / 100, currency: regra.before.currency })}` : null;
  return null;
}

const ROTULOS: Record<Exclude<LearnedRule["kind"], "remote">, string> = { term: "Termo", floor: "Mínimo", level: "Nível", place: "Lugar", company: "Empresa ou site" };

function CampoDaRegra({ regra }: { regra: Exclude<LearnedRule, { kind: "remote" }> }) {
  return (
    <Campo nome="value" rotulo={ROTULOS[regra.kind]}>
      {(atributos) =>
        regra.kind === "level" ? (
          <Seletor {...atributos} opcoes={LEVEL_NAMES} defaultValue={regra.value} />
        ) : (
          <input {...atributos} autoComplete="off" inputMode={regra.kind === "floor" ? "decimal" : undefined} defaultValue={regra.kind === "floor" ? typedAmount(regra.floor.cents / 100) : regra.value} className="campo" />
        )
      }
    </Campo>
  );
}

function Regra({ regra, perfil, aoTirar }: { regra: LearnedRule; perfil: ProfileRecord; aoTirar: () => void }) {
  const { aberta, abrir, fechar, refBotao } = useEdicao();
  const [conflitos, setConflitos] = useState<readonly string[]>([]);
  const texto = textoDaRegra(regra);
  const mais = efeito(regra);

  function pronto() {
    setConflitos([]);
    fechar();
  }
  function conferir(evento: FormEvent<HTMLLIElement>) {
    const { value } = evento.target as HTMLInputElement;
    if (regra.kind === "term") setConflitos(value.trim().length > 2 ? ownSearches(value, perfil.searchQueries) : []);
  }

  if (aberta && regra.kind !== "remote") {
    return (
      <li onInput={conferir} className="py-2">
        <Formulario
          rotulo={`Corrigir regra: ${texto}`}
          gravar={(dados) => editRuleAction(perfil.id, regra.id, { ...dados, dropSearches: conflitos.length > 0 })}
          aoGravar={pronto}
          aoCancelar={pronto}
          textoGravar={conflitos.length > 0 ? TIRAR_E_BLOQUEAR : "Salvar"}
        >
          <CampoDaRegra regra={regra} />
          <p role="status" className="text-meta text-alerta wrap-anywhere empty:hidden">
            {conflitos.length > 0 && textoDoConflito(conflitos, perfil.searchQueries)}
          </p>
        </Formulario>
      </li>
    );
  }
  return (
    <li className="flex items-start py-1">
      <div className="min-w-0 flex-1 pt-2 pr-2 wrap-anywhere">
        <p>{maiuscula(texto)}</p>
        {mais && <p className="text-meta text-tinta-2">{mais}</p>}
        <p className="text-meta text-tinta-3">
          {regra.from.title}, {dayAndMonth(regra.at)}
        </p>
      </div>
      {regra.kind !== "remote" && <BotaoIcone ref={refBotao} rotulo={`Corrigir regra: ${texto}`} onClick={abrir} />}
      <BotaoIcone rotulo={`Remover regra: ${texto}`} onClick={aoTirar}>
        <X size={16} />
      </BotaoIcone>
    </li>
  );
}

function Voto({ voto, aoTirar }: { voto: Vote; aoTirar: () => void }) {
  const Icone = voto.verdict.vote === "up" ? ThumbsUp : ThumbsDown;
  const motivo = voto.verdict.vote === "down" && voto.verdict.reason ? MOTIVOS[voto.verdict.reason] : null;
  return (
    <li className="flex items-start gap-3 py-1">
      <Icone size={16} aria-label={voto.verdict.vote === "up" ? "Boa recomendação" : "Má recomendação"} className="mt-3 flex-none text-tinta-2" />
      <div className="min-w-0 flex-1 pt-2 wrap-anywhere">
        <p>{voto.title}</p>
        <p className="text-meta text-tinta-3">{[voto.company, motivo, dayAndMonth(voto.at)].filter(Boolean).join(", ")}</p>
      </div>
      <BotaoIcone rotulo={`Remover voto: ${voto.title}`} onClick={aoTirar}>
        <X size={16} />
      </BotaoIcone>
    </li>
  );
}

interface Recado {
  texto: string;
  /** Só o voto se refaz daqui: a regra se cria de novo no anúncio. */
  voto?: Vote;
}

/**
 * Tudo o que os 👍 e 👎 mudaram neste perfil, com o anúncio que ensinou cada coisa: as regras, que
 * se corrigem e saem aqui, e os votos que a IA lê como exemplo.
 */
export function Aprendido({ perfil, votos: salvos }: { perfil: ProfileRecord; votos: readonly Vote[] }) {
  const [tirados, tirar] = useOptimistic<readonly string[], string>([], (atuais, id) => [...atuais, id]);
  const [todos, setTodos] = useState(false);
  const [recado, setRecado] = useState<Recado | null>(null);
  const [, iniciar] = useTransition();
  const titulo = useRef<HTMLHeadingElement>(null);
  const regras = perfil.learned.filter(({ id }) => !tirados.includes(id));
  const votos = salvos.filter(({ opportunityId }) => !tirados.includes(opportunityId));
  const exemplos = votos.filter(({ example }) => example);
  const outros = votos.filter(({ example }) => !example);

  function fazer(id: string | null, tarefa: () => Promise<void>, feito: Recado, falha: string) {
    setRecado(null);
    titulo.current?.focus({ preventScroll: true });
    iniciar(async () => {
      if (id) tirar(id);
      try {
        await tarefa();
        setRecado(feito);
      } catch {
        setRecado({ texto: falha });
      }
    });
  }
  const tirarRegra = (regra: LearnedRule) =>
    fazer(regra.id, () => forgetAction(perfil.id, [regra.id]), { texto: `Regra removida: ${textoDaRegra(regra)}. O que ela mudou voltou.` }, "A regra não foi removida. Tente de novo.");
  const tirarVoto = (voto: Vote) =>
    fazer(voto.opportunityId, () => saveVerdictAction(voto.opportunityId, null), { texto: `Voto removido: ${voto.title}.`, voto }, "O voto não foi removido. Tente de novo.");
  const refazer = (voto: Vote) =>
    fazer(null, () => saveVerdictAction(voto.opportunityId, voto.verdict, voto.at), { texto: `O voto voltou: ${voto.title}.` }, "O voto não voltou. Tente de novo.");

  // A coluna é longa: o aviso flutua, para o Desfazer estar à vista de qualquer altura dela.
  useEffect(() => {
    if (!recado) return;
    const prazo = setTimeout(() => setRecado(null), 12_000);
    return () => clearTimeout(prazo);
  }, [recado]);
  const { voto } = recado ?? {};
  const avisos = recado
    ? [
        {
          id: "aprendido",
          texto: recado.texto,
          acao: voto && (
            <button type="button" onClick={() => refazer(voto)} className={botao("fantasma", "text-acao!")}>
              Desfazer
            </button>
          ),
        },
      ]
    : [];

  const linhas = (lista: readonly Vote[]) => <ul>{lista.map((voto) => <Voto key={voto.opportunityId} voto={voto} aoTirar={() => tirarVoto(voto)} />)}</ul>;

  return (
    <section id="aprendido" aria-labelledby="titulo-aprendido" className="scroll-mt-4 border-t border-linha pt-4">
      <h3 ref={titulo} id="titulo-aprendido" tabIndex={-1} className="pt-2 text-secao outline-none">
        Aprendido com seus votos
      </h3>
      <p className="mt-1 text-tinta-2">
        {regras.length + votos.length === 0
          ? "Nada ainda. Marque em Vagas o que serviu e o que não serviu, e tudo o que isso mudar aparece aqui."
          : "Tudo o que os seus votos e o Ajustar com IA mudaram. Remover uma regra traz de volta o que ela escondia."}
      </p>
      {GRUPOS.map(({ titulo: nome, tipos }) => {
        const doGrupo = regras.filter(({ kind }) => tipos.includes(kind));
        if (doGrupo.length === 0) return null;
        return (
          <div key={nome} className="mt-4">
            <h4 className="text-meta text-tinta-3">{nome}</h4>
            <ul>
              {doGrupo.map((regra) => (
                <Regra key={regra.id} regra={regra} perfil={perfil} aoTirar={() => tirarRegra(regra)} />
              ))}
            </ul>
            {tipos.includes("company") && (
              <Link href="/conexoes#lista-negra" className="inline-flex min-h-10 items-center text-meta text-acao underline underline-offset-3 max-mesa:min-h-11">
                Ver a lista negra inteira
              </Link>
            )}
          </div>
        );
      })}
      {exemplos.length > 0 && (
        <div className="mt-4">
          <h4 className="text-meta text-tinta-3">Votos que a IA lê como exemplo</h4>
          <p className="text-meta text-tinta-2">Os 4 últimos de cada lado vão junto do pedido de nota.</p>
          {linhas(exemplos)}
        </div>
      )}
      {outros.length > 0 && (
        <div className="mt-4">
          <button type="button" aria-expanded={todos} onClick={() => setTodos(!todos)} className={botao("fantasma", "-ml-3 text-meta text-acao!")}>
            {todos ? "Esconder os outros votos" : `Mostrar ${outros.length === 1 ? "o outro voto" : `os outros ${integer(outros.length)} votos`}`}
          </button>
          {todos && (
            <>
              <p className="text-meta text-tinta-2">Contam na precisão, mas não vão para a IA.</p>
              {linhas(outros)}
            </>
          )}
        </div>
      )}
      <PilhaDeAvisos avisos={avisos} />
    </section>
  );
}
