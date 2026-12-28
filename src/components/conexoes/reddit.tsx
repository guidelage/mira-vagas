"use client";

import { ExternalLink } from "lucide-react";
import { removeRedditAction, saveRedditAction } from "@/app/(app)/conexoes/actions";
import { botao } from "../botao";
import { Apagar, Campo, Formulario, useEdicao } from "../formulario";

const PASSOS = [
  "Peça acesso à API para uso pessoal. A Reddit analisa cada pedido e pode recusar.",
  'Com o acesso aprovado, crie um aplicativo do tipo "script". No campo "redirect uri", use http://localhost.',
  "Copie o código que fica embaixo do nome dele e o segredo, e cole aqui.",
];

function Ligar({ fechar }: { fechar: () => void }) {
  return (
    <div className="grid gap-6">
      <ol className="grid list-decimal gap-1 pl-5 text-tinta-2 marker:text-tinta-3">
        {PASSOS.map((passo) => (
          <li key={passo}>{passo}</li>
        ))}
      </ol>
      <Formulario
        rotulo="Acesso da Reddit"
        gravar={saveRedditAction}
        aoGravar={fechar}
        aoCancelar={fechar}
        textoGravar="Guardar acesso"
        extra={
          <a href="https://www.reddit.com/prefs/apps" target="_blank" rel="noreferrer" className={botao("fantasma")}>
            Abrir aplicativos da Reddit
            <ExternalLink size={16} />
          </a>
        }
        className="@xl:grid-cols-2"
      >
        <Campo nome="id" rotulo="Código do aplicativo">
          {(atributos) => <input {...atributos} required autoComplete="off" autoCapitalize="off" spellCheck={false} className="campo font-mono" />}
        </Campo>
        <Campo nome="secret" rotulo="Segredo">
          {(atributos) => <input {...atributos} required autoComplete="off" autoCapitalize="off" spellCheck={false} className="campo font-mono" />}
        </Campo>
      </Formulario>
    </div>
  );
}

export function Reddit({ ligada }: { ligada: boolean }) {
  const { aberta, abrir, fechar, refBotao } = useEdicao();
  if (aberta) return <Ligar fechar={fechar} />;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <p className="flex min-w-0 flex-1 basis-40 items-baseline gap-2 text-meta text-tinta-2">
        <span aria-hidden="true" className={`size-2 flex-none rounded-pilula ${ligada ? "bg-ok" : "bg-linha-campo"}`} />
        {ligada ? "Lendo com o seu acesso" : "Lendo sem acesso"}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <button ref={refBotao} type="button" onClick={abrir} className={botao("linha")}>
          {ligada ? "Trocar acesso" : "Usar meu acesso"}
        </button>
        {ligada && (
          <Apagar
            rotulo="Remover"
            alvo="Reddit"
            aviso="O acesso sai deste computador e a Reddit volta a ser lida pelo caminho público. Os anúncios que já chegaram continuam."
            apagar={removeRedditAction}
            aoApagar={() => refBotao.current?.focus()}
          />
        )}
      </div>
    </div>
  );
}
