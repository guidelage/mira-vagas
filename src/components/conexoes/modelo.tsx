"use client";

import { ArrowUp, Plus, X } from "lucide-react";
import { useId, useOptimistic, useRef, useState, useTransition } from "react";
import { addModelAction, saveChainAction } from "@/app/(app)/conexoes/actions";
import type { Task } from "@/lib/ai/catalog";
import { botao } from "../botao";
import { BotaoIcone, Campo, Formulario, Seletor, useEdicao } from "../formulario";

type Grupos = Record<string, Record<string, string>>;

/** O mesmo modelo duas vezes na ordem não é reserva: ele some das outras linhas. */
const semRepetir = (grupos: Grupos, usados: readonly string[]): Grupos =>
  Object.fromEntries(
    Object.entries(grupos)
      .map(([nome, modelos]) => [nome, Object.fromEntries(Object.entries(modelos).filter(([codigo]) => !usados.includes(codigo)))] as const)
      .filter(([, modelos]) => Object.keys(modelos).length > 0),
  );

const provedor = (codigo = "") => codigo.split(":")[0];

/**
 * Duas reservas possíveis: outro provedor, que tem outro limite de conta, ou outro
 * modelo da mesma chave. No catálogo o mais leve vem por último, e é ele que entra.
 */
function proximos(grupos: Grupos, ordem: readonly string[]): { rotulo: string; codigo: string }[] {
  const livres = Object.entries(semRepetir(grupos, ordem)).map(([nome, modelos]) => ({ nome, codigos: Object.keys(modelos) }));
  const deFora = livres.find(({ codigos }) => !ordem.some((usado) => provedor(usado) === provedor(codigos[0])))?.codigos[0];
  const daCasa = livres.find(({ codigos }) => provedor(codigos[0]) === provedor(ordem[0]));
  return [
    ...(deFora ? [{ rotulo: "Reserva de outro provedor", codigo: deFora }] : []),
    ...(daCasa ? [{ rotulo: `Outro modelo na chave ${daCasa.nome}`, codigo: daCasa.codigos.at(-1) ?? "" }] : []),
  ];
}

/** Quem faz e quem assume, em ordem. Muda na hora; se o banco recusar, volta ao que estava salvo. */
export function Modelo({
  tarefa,
  rotulo,
  ajuda,
  grupos,
  ordem: salva,
  fora = {},
  aberto = false,
}: {
  tarefa: Task;
  rotulo: string;
  ajuda: string;
  grupos: Grupos;
  /** "provedor:modelo", do primeiro à última reserva. Vazia sem nenhuma chave. */
  ordem: readonly string[];
  /** Quem está sem cota, e em quanto tempo volta. */
  fora?: Readonly<Record<string, string>>;
  /** A NVIDIA está ligada: dá para escrever o nome de um modelo que não está na lista. */
  aberto?: boolean;
}) {
  const id = useId();
  const [ordem, mostrar] = useOptimistic(salva);
  const [falhou, setFalhou] = useState(false);
  const [aviso, setAviso] = useState("");
  const [, iniciar] = useTransition();
  const { aberta: escrevendo, abrir: escrever, fechar: pararDeEscrever, refBotao: botaoOutro } = useEdicao();
  const caixa = useRef<HTMLFieldSetElement>(null);
  const nome = (codigo: string) => (Object.values(grupos).find((modelos) => codigo in modelos)?.[codigo] ?? codigo).replace(/, [^,]*$/, "");

  function gravar(proxima: string[], frase: string) {
    setFalhou(false);
    setAviso(frase);
    // A linha mexida some ou muda de lugar: o foco vai para o botão que sempre existe.
    if (proxima.length !== ordem.length || frase) caixa.current?.focus({ preventScroll: true });
    iniciar(async () => {
      mostrar(proxima);
      try {
        await saveChainAction(tarefa, proxima);
      } catch {
        setFalhou(true);
      }
    });
  }
  const trocar = (posicao: number, codigo: string) => gravar(ordem.with(posicao, codigo), "");
  const subir = (posicao: number) => {
    const codigo = ordem[posicao] ?? "";
    gravar(ordem.toSpliced(posicao, 1).toSpliced(posicao - 1, 0, codigo), `${nome(codigo)} agora é ${posicao === 1 ? "o primeiro" : `a reserva ${posicao - 1}`}.`);
  };

  return (
    <fieldset ref={caixa} tabIndex={-1} aria-describedby={`${id}-ajuda`} className="min-w-0 outline-none">
      <legend className="text-meta font-semibold text-tinta-2">{rotulo}</legend>
      <p id={`${id}-ajuda`} className="mb-2 text-meta text-tinta-3">
        {ordem.length === 0 ? "Ligue uma chave para escolher o modelo." : ajuda}
      </p>
      {ordem.length > 0 && (
        <ol className="grid max-w-140 gap-2">
          {ordem.map((codigo, posicao) => {
            const papel = posicao === 0 ? "Primeiro" : `Reserva ${posicao}`;
            return (
              <li key={codigo} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 @lg:grid-cols-[5.5rem_minmax(0,1fr)_auto]">
                <span className="text-meta text-tinta-3 @max-lg:col-span-2">{papel}</span>
                <Seletor
                  name={`${tarefa}-${posicao}`}
                  aria-label={`${rotulo}: ${papel.toLowerCase()}`}
                  grupos={semRepetir(grupos, ordem.filter((outro) => outro !== codigo))}
                  defaultValue={codigo}
                  onChange={(valor) => trocar(posicao, valor)}
                />
                <span className="flex w-21 justify-end max-mesa:w-23">
                  {posicao > 0 && (
                    <BotaoIcone rotulo={`Subir ${nome(codigo)}`} onClick={() => subir(posicao)}>
                      <ArrowUp size={16} />
                    </BotaoIcone>
                  )}
                  {ordem.length > 1 && (
                    <BotaoIcone rotulo={`Tirar ${nome(codigo)} da ordem`} onClick={() => gravar(ordem.toSpliced(posicao, 1), `${nome(codigo)} saiu da ordem.`)}>
                      <X size={16} />
                    </BotaoIcone>
                  )}
                </span>
                {fora[codigo] && (
                  <p className="col-span-full text-meta text-alerta @lg:col-start-2">
                    A cota de hoje acabou. Ele volta à fila em {fora[codigo]}
                    {posicao < ordem.length - 1 ? " e o próximo atende até lá." : "."}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {escrevendo && (
        <Formulario
          rotulo={`Outro modelo da NVIDIA para ${rotulo.toLowerCase()}`}
          gravar={(dados) => addModelAction(tarefa, dados)}
          aoGravar={pararDeEscrever}
          aoCancelar={pararDeEscrever}
          textoGravar="Pôr na ordem"
          variante="linha"
          className="mt-3 max-w-140"
        >
          <Campo nome="model" rotulo="Nome do modelo na NVIDIA" ajuda="Como aparece em build.nvidia.com/models, com a barra. Ex.: qwen/qwen4-35b-a3b">
            {(atributos) => <input {...atributos} required autoComplete="off" autoCapitalize="off" spellCheck={false} className="campo font-mono" />}
          </Campo>
        </Formulario>
      )}
      {ordem.length > 0 && ordem.length < 6 && !escrevendo && (
        <div className="mt-1 -ml-2 flex flex-wrap gap-x-2">
          {proximos(grupos, ordem).map(({ rotulo, codigo }) => (
            <button key={rotulo} type="button" onClick={() => gravar([...ordem, codigo], `${nome(codigo)} entrou como reserva.`)} className={botao("fantasma")}>
              <Plus size={16} />
              {rotulo}
            </button>
          ))}
          {aberto && (
            <button ref={botaoOutro} type="button" onClick={escrever} className={botao("fantasma")}>
              <Plus size={16} />
              Digitar outro modelo
            </button>
          )}
        </div>
      )}
      <p role="status" className="sr-only">
        {aviso}
      </p>
      <p role="alert" className="text-meta text-erro not-empty:pt-1">
        {falhou && "A ordem não foi salva. Tente de novo."}
      </p>
    </fieldset>
  );
}
