"use client";

import { ExternalLink, Plus } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { connectEndpointAction, connectKeyAction, removeKeyAction, saveFreeAction, testConnectionAction } from "@/app/(app)/conexoes/actions";
import { ofProvider, theProvider, type Provider } from "@/lib/ai/catalog";
import type { Connection, Health } from "@/lib/ai/connections";
import { botao } from "../botao";
import { Apagar, Campo, Formulario, Seletor, useEdicao } from "../formulario";
import { Interruptor } from "../interruptor";

export interface LinhaDeChave {
  provedor: Provider;
  nome: string;
  familia: string;
  ondePegar: string;
  chave: { last4: string; health: Health; quando: string; free?: true } | null;
}

const ESTADOS: Record<Health, { texto: string; cor: string }> = {
  ok: { texto: "Ligada", cor: "bg-ok" },
  unconfirmed: { texto: "Guardada, sem confirmação", cor: "bg-alerta" },
  refused: { texto: "Chave recusada", cor: "bg-erro" },
  no_credit: { texto: "Conta sem crédito", cor: "bg-erro" },
  unreadable: { texto: "Não abre mais, cole de novo", cor: "bg-erro" },
};

function LigarChave({ linhas, focar, fechar }: { linhas: readonly LinhaDeChave[]; focar: boolean; fechar?: () => void }) {
  return (
    <Formulario
      rotulo="Ligar chave"
      gravar={connectKeyAction}
      aoGravar={() => fechar?.()}
      aoCancelar={fechar}
      textoGravar="Ligar chave"
      focar={focar}
      className="@xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"
    >
      <Campo nome="key" rotulo="Chave de API" ajuda="Cole aqui. O MiraVagas testa antes de guardar, sem gastar nada.">
        {(atributos) => (
          <input {...atributos} required autoComplete="off" autoCapitalize="off" spellCheck={false} className="campo font-mono" />
        )}
      </Campo>
      <Campo nome="provider" rotulo="Provedor">
        {(atributos) => (
          <Seletor
            {...atributos}
            opcoes={{ auto: "Reconhecer pela chave", ...Object.fromEntries(linhas.map(({ provedor, nome }) => [provedor, nome])) }}
          />
        )}
      </Campo>
    </Formulario>
  );
}

/** Pergunta ao provedor se a chave ainda vale. */
function useTeste(provedor: Provider, funciona: string) {
  const [resposta, setResposta] = useState<{ ok: boolean; texto: string } | null>(null);
  const [testando, iniciar] = useTransition();

  function testar() {
    if (testando) return;
    setResposta(null);
    iniciar(async () => {
      try {
        const problema = await testConnectionAction(provedor);
        setResposta({ ok: !problema, texto: problema ?? `${theProvider(provedor)} respondeu: ${funciona}.` });
      } catch {
        setResposta({ ok: false, texto: "O teste não rodou. Tente de novo." });
      }
    });
  }

  return { resposta, testando, testar };
}

function Linha({
  linha: { provedor, nome, familia, ondePegar, chave },
  aoRemover,
}: {
  linha: LinhaDeChave;
  aoRemover: () => void;
}) {
  const { resposta, testando, testar } = useTeste(provedor, "a chave funciona");
  const estado = chave && ESTADOS[chave.health];
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 border-linha py-3 not-first:border-t">
      <div className={`min-w-0 flex-1 ${chave ? "basis-64" : "basis-40"}`}>
        <p>
          <span className="font-semibold">{nome}</span> <span className="text-tinta-3">{familia}</span>
        </p>
        <p className="flex items-baseline gap-2 text-meta text-tinta-2">
          <span aria-hidden="true" className={`size-2 flex-none rounded-pilula ${estado ? estado.cor : "bg-linha-campo"}`} />
          <span>
            {chave && estado ? (
              <>
                {estado.texto}
                {chave.health === "ok" && `, conferida ${chave.quando}`}
                <span className="ml-2 font-mono text-tinta-3">
                  <span className="sr-only">Final </span>
                  <span aria-hidden="true">••••</span>
                  {chave.last4}
                </span>
              </>
            ) : (
              "Não ligada"
            )}
          </span>
        </p>
        {provedor === "nvidia" && (
          <p className="mt-1 text-meta text-tinta-3">
            O acesso comum é de avaliação, com créditos grátis. Não envie o que não pode sair do seu computador.
          </p>
        )}
        {provedor === "gemini" && (
          <p className="mt-1 text-meta text-tinta-3">
            Na cota grátis, o Google pode usar o que você envia para melhorar os produtos dele.
          </p>
        )}
      </div>
      {chave ? (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" aria-busy={testando} onClick={testar} className={botao("linha")}>
            {testando ? "Testando" : "Testar"}
            <span className="sr-only">: {nome}</span>
          </button>
          <Apagar
            rotulo="Remover"
            alvo={nome}
            aviso={`A chave ${ofProvider(provedor)} sai deste computador. No site do provedor ela continua valendo.`}
            apagar={() => removeKeyAction(provedor)}
            aoApagar={aoRemover}
          />
        </div>
      ) : (
        <a href={ondePegar} target="_blank" rel="noreferrer" className={botao("fantasma")}>
          Criar chave
          <span className="sr-only"> no site {ofProvider(provedor)}</span>
          <ExternalLink size={16} />
        </a>
      )}
      {chave && (
        <Interruptor
          rotulo={provedor === "nvidia" ? "Créditos ou plano gratuito" : "Chave em plano gratuito"}
          alvo={nome}
          ajuda={
            chave.free
              ? "Os tokens aparecem em Evals e custos, mas valem US$ 0,00 e não contam no teto do dia."
              : provedor === "nvidia" && "A NVIDIA não publica preço por token. Em conta paga, os tokens são contados, mas o valor aparece como zero: acompanhe no site dela."
          }
          ligado={Boolean(chave.free)}
          gravar={(free) => saveFreeAction(provedor, free)}
          className="basis-full"
        />
      )}
      <p role="status" className={`basis-full text-meta empty:hidden ${resposta?.ok ? "text-ok" : "text-erro"}`}>
        {resposta?.texto}
      </p>
    </li>
  );
}

type Proprio = Connection & { quando: string };
const emTexto = (preco: number | undefined) => (preco ? String(preco).replace(".", ",") : "");

function LigarEndereco({ proprio, fechar }: { proprio: Proprio | null; fechar: () => void }) {
  const { url, model } = proprio?.endpoint ?? {};
  const codigo = { autoComplete: "off", autoCapitalize: "off", spellCheck: false, className: "campo font-mono" };
  return (
    <Formulario rotulo="Ligar endereço próprio" gravar={connectEndpointAction} aoGravar={fechar} aoCancelar={fechar} textoGravar="Ligar endereço" className="py-4 @xl:grid-cols-2">
      <Campo nome="url" rotulo="Endereço da API" ajuda="Exemplo: http://localhost:11434/v1" className="@xl:col-span-2">
        {(atributos) => <input {...atributos} {...codigo} required inputMode="url" defaultValue={url} />}
      </Campo>
      <Campo nome="model" rotulo="Nome do modelo" ajuda="Como o servidor o chama.">
        {(atributos) => <input {...atributos} {...codigo} required defaultValue={model?.id} />}
      </Campo>
      <Campo nome="key" rotulo="Chave, se ele pedir" ajuda={proprio?.last4 ? `Em branco, continua a que termina em ${proprio.last4}.` : "Modelo no próprio computador quase nunca pede."}>
        {(atributos) => <input {...atributos} {...codigo} />}
      </Campo>
      <Campo nome="input" rotulo="Preço de entrada, em US$" ajuda="Por milhão de tokens. Em branco, conta como grátis.">
        {(atributos) => <input {...atributos} inputMode="decimal" autoComplete="off" defaultValue={emTexto(model?.input)} className="campo" />}
      </Campo>
      <Campo nome="output" rotulo="Preço de saída, em US$" ajuda="É com ele que o teto do dia funciona.">
        {(atributos) => <input {...atributos} inputMode="decimal" autoComplete="off" defaultValue={emTexto(model?.output)} className="campo" />}
      </Campo>
    </Formulario>
  );
}

/** Um gateway, outro provedor ou um modelo neste computador: tudo que fala o formato da OpenAI. */
function EnderecoProprio({ proprio }: { proprio: Proprio | null }) {
  const { aberta, abrir, fechar, refBotao } = useEdicao();
  const { resposta, testando, testar } = useTeste("custom", "está tudo certo");
  if (aberta) {
    return (
      <li className="border-t border-linha">
        <LigarEndereco proprio={proprio} fechar={fechar} />
      </li>
    );
  }
  const estado = proprio && ESTADOS[proprio.health];
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-linha py-3">
      <div className="min-w-0 flex-1 basis-64">
        <p>
          <span className="font-semibold">Endereço próprio</span> <span className="text-tinta-3">compatível com OpenAI</span>
        </p>
        <p className="flex items-baseline gap-2 text-meta text-tinta-2">
          <span aria-hidden="true" className={`size-2 flex-none rounded-pilula ${estado ? estado.cor : "bg-linha-campo"}`} />
          <span className="min-w-0 wrap-anywhere">
            {proprio && estado ? (
              <>
                {estado.texto}
                {proprio.health === "ok" && `, conferido ${proprio.quando}`}
                <span className="block font-mono text-tinta-3">
                  {proprio.endpoint?.model.id} em {proprio.endpoint?.url}
                </span>
              </>
            ) : (
              "Outro provedor, um gateway ou um modelo neste computador"
            )}
          </span>
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {proprio && (
          <button type="button" aria-busy={testando} onClick={testar} className={botao("linha")}>
            {testando ? "Testando" : "Testar"}
            <span className="sr-only">: endereço próprio</span>
          </button>
        )}
        <button ref={refBotao} type="button" onClick={abrir} className={botao(proprio ? "linha" : "fantasma")}>
          {proprio ? "Mudar" : "Ligar"}
          <span className="sr-only"> endereço próprio</span>
        </button>
        {proprio && (
          <Apagar
            rotulo="Remover"
            alvo="endereço próprio"
            aviso="O endereço, o modelo e a chave saem deste computador."
            apagar={() => removeKeyAction("custom")}
            aoApagar={() => refBotao.current?.focus()}
          />
        )}
      </div>
      <p role="status" className={`basis-full text-meta empty:hidden ${resposta?.ok ? "text-ok" : "text-erro"}`}>
        {resposta?.texto}
      </p>
    </li>
  );
}

export function Chaves({ linhas, proprio }: { linhas: readonly LinhaDeChave[]; proprio: Proprio | null }) {
  const { aberta, abrir, fechar, refBotao } = useEdicao();
  const [removeu, setRemoveu] = useState(false);
  const nenhuma = linhas.every(({ chave }) => !chave);
  // Ligada a primeira chave, o formulário dá lugar ao botão, que recebe o foco.
  const estavaVazia = useRef(nenhuma);
  useEffect(() => {
    if (estavaVazia.current && !nenhuma) refBotao.current?.focus();
    estavaVazia.current = nenhuma;
  }, [nenhuma, refBotao]);
  return (
    <>
      {nenhuma ? (
        <LigarChave linhas={linhas} focar={removeu} />
      ) : aberta ? (
        <LigarChave linhas={linhas} focar fechar={fechar} />
      ) : (
        <button ref={refBotao} type="button" onClick={abrir} className={botao("linha")}>
          <Plus size={16} />
          Ligar ou trocar chave
        </button>
      )}
      <ul className="mt-4 border-y border-linha">
        {linhas.map((linha) => (
          // Trocar ou tirar a chave recomeça a linha: o teste antigo não vale para a nova.
          <Linha
            key={`${linha.provedor}-${linha.chave?.last4 ?? ""}`}
            linha={linha}
            aoRemover={() => {
              setRemoveu(true);
              refBotao.current?.focus();
            }}
          />
        ))}
        <EnderecoProprio key={`${proprio?.endpoint?.url} ${proprio?.endpoint?.model.id}`} proprio={proprio} />
      </ul>
    </>
  );
}
