"use client";

import { Check, ChevronDown, Pencil } from "lucide-react";
import {
  createContext,
  startTransition,
  use,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
} from "react";
import { flushSync } from "react-dom";
import { botao } from "./botao";

/*
 * Edição no lugar (DESIGN.md, 4.6). Os campos são nativos e não controlados: o
 * servidor confere tudo e devolve um recado por campo.
 */

type Erros = Record<string, string>;
export interface Resposta {
  errors?: Erros;
  id?: string;
}

const Contexto = createContext<{ erros: Erros; prefixo: string }>({ erros: {}, prefixo: "" });

/** Campo repetido leva "[]" no nome e vira lista. */
function ler(form: HTMLFormElement): Record<string, unknown> {
  const dados = new FormData(form);
  return Object.fromEntries(
    [...new Set(dados.keys())].map((nome) =>
      nome.endsWith("[]") ? [nome.slice(0, -2), dados.getAll(nome)] : [nome, dados.get(nome)],
    ),
  );
}

/** Abre e fecha uma edição, devolvendo o foco ao botão que a abriu. */
export function useEdicao() {
  const [aberta, setAberta] = useState(false);
  const refBotao = useRef<HTMLButtonElement>(null);
  const estava = useRef(false);
  useEffect(() => {
    if (estava.current && !aberta) refBotao.current?.focus();
    estava.current = aberta;
  }, [aberta]);
  return { aberta, refBotao, abrir: () => setAberta(true), fechar: () => setAberta(false) };
}

export function Formulario({
  rotulo,
  gravar,
  aoGravar,
  aoCancelar,
  textoGravar = "Salvar",
  variante = "acao",
  focar = true,
  extra,
  className = "",
  children,
}: {
  rotulo: string;
  gravar: (dados: Record<string, unknown>) => Promise<Resposta>;
  aoGravar: (resposta: Resposta) => void;
  aoCancelar?: () => void;
  textoGravar?: string;
  /** "linha" quando a tela já tem o seu botão cheio. */
  variante?: "acao" | "linha";
  /** Falso em formulário que já nasce aberto com a página. */
  focar?: boolean;
  extra?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const prefixo = useId();
  const form = useRef<HTMLFormElement>(null);
  const inicial = useRef("");
  const [erros, setErros] = useState<Erros>({});
  const [falhou, setFalhou] = useState(false);
  const [gravando, iniciar] = useTransition();

  useEffect(() => {
    if (!form.current) return;
    inicial.current = JSON.stringify(ler(form.current));
    if (focar) form.current.querySelector<HTMLElement>("input, select, textarea")?.focus();
  }, [focar]);

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (gravando) return;
    const alvo = evento.currentTarget;
    setFalhou(false);
    iniciar(async () => {
      try {
        const resposta = await gravar(ler(alvo));
        if (!resposta.errors) {
          startTransition(() => aoGravar(resposta));
          return;
        }
        const { errors } = resposta;
        flushSync(() => setErros(errors));
        alvo.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      } catch {
        setFalhou(true);
      }
    });
  }

  /** Esc cancela, menos quando apagaria o que a pessoa acabou de escrever. */
  function aoTeclar(evento: KeyboardEvent<HTMLFormElement>) {
    if (evento.key !== "Escape" || !aoCancelar || evento.defaultPrevented) return;
    if (JSON.stringify(ler(evento.currentTarget)) === inicial.current) aoCancelar();
  }

  function aoDigitar(evento: FormEvent<HTMLFormElement>) {
    const nome = (evento.target as HTMLInputElement).name.replace(/\[\]$/, "");
    if (nome in erros) setErros((atuais) => Object.fromEntries(Object.entries(atuais).filter(([campo]) => campo !== nome)));
  }

  return (
    <form
      ref={form}
      noValidate
      aria-label={rotulo}
      onSubmit={enviar}
      onKeyDown={aoTeclar}
      onInput={aoDigitar}
      className={`grid gap-4 ${className}`}
    >
      <Contexto value={{ erros, prefixo }}>{children}</Contexto>
      <div className="col-span-full grid gap-2 pt-2">
        <p role="alert" className="text-meta text-erro empty:hidden">
          {falhou && "As mudanças não foram salvas. Tente de novo."}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" aria-busy={gravando} className={botao(variante)}>
            {textoGravar}
          </button>
          {aoCancelar && (
            <button type="button" onClick={aoCancelar} className={botao("linha")}>
              Cancelar
            </button>
          )}
          {extra}
        </div>
      </div>
    </form>
  );
}

interface Atributos {
  id: string;
  name: string;
  "aria-invalid"?: true;
  "aria-describedby"?: string;
}

/** Rótulo em cima, ajuda embaixo. O erro toma o lugar da ajuda, então o botão não foge de quem vai tocar nele. */
export function Campo({
  nome,
  rotulo,
  ajuda,
  className = "",
  children,
}: {
  nome: string;
  rotulo: string;
  ajuda?: string;
  className?: string;
  children: (atributos: Atributos) => ReactNode;
}) {
  const { erros, prefixo } = use(Contexto);
  const id = `${prefixo}-${nome}`;
  const erro = erros[nome];
  const descricao = erro ? `${id}-erro` : ajuda ? `${id}-ajuda` : "";
  return (
    <div className={`min-w-0 ${className}`}>
      <label htmlFor={id} className="mb-1 block text-meta font-semibold text-tinta-2">
        {rotulo}
      </label>
      {children({
        id,
        name: nome,
        "aria-invalid": erro ? true : undefined,
        "aria-describedby": descricao || undefined,
      })}
      {(erro || ajuda) && (
        <div className="mt-1 grid text-meta *:col-start-1 *:row-start-1">
          {ajuda && (
            <p id={`${id}-ajuda`} className={`text-tinta-3 ${erro ? "invisible" : ""}`}>
              {ajuda}
            </p>
          )}
          {erro && (
            <p id={`${id}-erro`} className="text-erro">
              {erro}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

type Opcoes = Readonly<Record<string, string>>;

const itens = (opcoes: Opcoes) =>
  Object.entries(opcoes).map(([valor, texto]) => (
    <option key={valor} value={valor}>
      {texto}
    </option>
  ));

export function Seletor({
  opcoes,
  grupos,
  className = "",
  ...atributos
}: {
  opcoes?: Opcoes;
  /** Opções separadas por título. */
  grupos?: Readonly<Record<string, Opcoes>>;
  className?: string;
  name: string;
  id?: string;
  defaultValue?: string;
  "aria-label"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
  onChange?: (valor: string) => void;
}) {
  const { onChange, ...resto } = atributos;
  return (
    <div className={`relative ${className}`}>
      <select {...resto} onChange={onChange && ((evento) => onChange(evento.target.value))} className="campo seletor truncate pr-8!">
        {opcoes && itens(opcoes)}
        {grupos &&
          Object.entries(grupos).map(([titulo, opcoes]) => (
            <optgroup key={titulo} label={titulo}>
              {itens(opcoes)}
            </optgroup>
          ))}
      </select>
      <ChevronDown
        size={16}
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-tinta-3"
      />
    </div>
  );
}

/** Marcar vários: caixas nativas com cara de botão. O visto aparece junto da cor. */
export function Marcacoes({
  nome,
  legenda,
  ajuda,
  opcoes,
  marcadas,
}: {
  nome: string;
  legenda: string;
  ajuda?: string;
  opcoes: Readonly<Record<string, string>>;
  marcadas: readonly string[];
}) {
  const { erros, prefixo } = use(Contexto);
  const erro = erros[nome];
  return (
    <fieldset className="min-w-0" aria-describedby={erro ? `${prefixo}-${nome}-erro` : undefined}>
      <legend className="mb-1 text-meta font-semibold text-tinta-2">{legenda}</legend>
      <div className="flex flex-wrap gap-2">
        {Object.entries(opcoes).map(([valor, texto]) => (
          <label
            key={valor}
            className={botao(
              "linha",
              "group relative px-2! font-normal! has-checked:border-acao has-checked:bg-acao-suave has-checked:text-acao has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-acao",
            )}
          >
            <input
              type="checkbox"
              name={`${nome}[]`}
              value={valor}
              defaultChecked={marcadas.includes(valor)}
              className="absolute inset-0 size-full cursor-pointer appearance-none opacity-0"
            />
            <Check size={16} aria-hidden="true" className="hidden group-has-checked:block" />
            {texto}
          </label>
        ))}
      </div>
      {erro ? (
        <p id={`${prefixo}-${nome}-erro`} role="alert" className="mt-1 text-meta text-erro">
          {erro}
        </p>
      ) : (
        ajuda && <p className="mt-1 text-meta text-tinta-3">{ajuda}</p>
      )}
    </fieldset>
  );
}

export function BotaoIcone({
  rotulo,
  onClick,
  ref,
  id,
  children = <Pencil size={16} />,
  className = "",
}: {
  rotulo: string;
  onClick: () => void;
  id?: string;
  ref?: Ref<HTMLButtonElement>;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <button
      ref={ref}
      id={id}
      type="button"
      aria-label={rotulo}
      title={rotulo}
      onClick={onClick}
      className={botao("fantasma", `w-10 flex-none px-0! max-mesa:w-11 ${className}`)}
    >
      {children}
    </button>
  );
}

/** Apagar em dois passos, no lugar: o segundo diz o que vai junto. */
export function Apagar({
  rotulo,
  alvo,
  aviso,
  apagar,
  aoApagar,
}: {
  rotulo: string;
  /** O que sai, para o leitor de tela, quando há vários botões iguais. */
  alvo?: string;
  aviso: string;
  /** Pode devolver o motivo de não ter apagado. */
  apagar: () => Promise<void | Resposta>;
  aoApagar?: () => void;
}) {
  const [falha, setFalha] = useState("");
  const [apagando, iniciar] = useTransition();
  const { aberta, abrir, fechar, refBotao } = useEdicao();
  const manter = useRef<HTMLButtonElement>(null);
  const idAviso = useId();
  useEffect(() => {
    if (aberta) manter.current?.focus();
  }, [aberta]);

  function confirmar() {
    if (apagando) return;
    setFalha("");
    iniciar(async () => {
      try {
        const motivo = Object.values((await apagar())?.errors ?? {})[0];
        if (motivo) setFalha(motivo);
        else aoApagar?.();
      } catch {
        setFalha("Não foi apagado. Tente de novo.");
      }
    });
  }

  if (!aberta) {
    return (
      <button ref={refBotao} type="button" onClick={abrir} className={botao("perigo")}>
        {rotulo}
        {alvo && <span className="sr-only">: {alvo}</span>}
      </button>
    );
  }
  return (
    <div
      role="group"
      aria-labelledby={idAviso}
      onKeyDown={(evento) => {
        if (evento.key !== "Escape") return;
        evento.preventDefault(); // o formulário em volta também escuta Esc
        fechar();
      }}
      className="flex flex-wrap items-center gap-2"
    >
      <p id={idAviso} className="basis-full text-tinta-2">
        {aviso}
      </p>
      <button type="button" aria-busy={apagando} onClick={confirmar} className={botao("perigo")}>
        {rotulo}
      </button>
      <button ref={manter} type="button" onClick={fechar} className={botao("linha")}>
        Manter
      </button>
      <p role="alert" className="basis-full text-meta text-erro empty:hidden">
        {falha}
      </p>
    </div>
  );
}
