"use client";

import { ExternalLink } from "lucide-react";
import { removeHostAction, saveHostAction } from "@/app/(app)/conexoes/actions";
import type { HostView } from "@/lib/dossier/host";
import { botao } from "../botao";
import { Apagar, Campo, Formulario, useEdicao } from "../formulario";

/** Abre a criação do token com as duas permissões já marcadas. */
const CRIAR_TOKEN = `https://dash.cloudflare.com/?${new URLSearchParams({
  to: "/:account/api-tokens",
  permissionGroupKeys: JSON.stringify([
    { key: "page", type: "edit" },
    { key: "workers_kv_storage", type: "edit" },
  ]),
  name: "MiraVagas",
})}`;

const PASSOS = [
  "Crie o token com as permissões Cloudflare Pages e Workers KV Storage, as duas em Editar. A segunda serve só para contar visitas.",
  "Copie o ID da conta. Ele é a sequência de 32 letras e números no endereço do painel da Cloudflare.",
  "Cole os dois aqui. O MiraVagas confere com a Cloudflare antes de guardar.",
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
        rotulo="Ligar a Cloudflare"
        gravar={saveHostAction}
        aoGravar={fechar}
        aoCancelar={fechar}
        textoGravar="Ligar Cloudflare"
        extra={
          <a href={CRIAR_TOKEN} target="_blank" rel="noreferrer" className={botao("fantasma")}>
            Criar token
            <ExternalLink size={16} />
          </a>
        }
        className="@xl:grid-cols-2"
      >
        <Campo nome="account" rotulo="ID da conta">
          {(atributos) => <input {...atributos} required autoComplete="off" autoCapitalize="off" spellCheck={false} className="campo font-mono" />}
        </Campo>
        <Campo nome="token" rotulo="Token">
          {(atributos) => <input {...atributos} type="password" required autoComplete="off" className="campo font-mono" />}
        </Campo>
      </Formulario>
    </div>
  );
}

const noAr = (total: number) => (total === 0 ? "nenhum dossiê no ar" : total === 1 ? "1 dossiê no ar" : `${total} dossiês no ar`);

export function Cloudflare({ ligacao: { status, counts, pages } }: { ligacao: HostView }) {
  const { aberta, abrir, fechar, refBotao } = useEdicao();
  if (aberta) return <Ligar fechar={fechar} />;
  const ligada = status !== "off";
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <p className="flex min-w-0 flex-1 basis-60 items-baseline gap-2 text-meta text-tinta-2">
        <span aria-hidden="true" className={`size-2 flex-none rounded-pilula ${status === "on" ? "bg-ok" : status === "locked" ? "bg-alerta" : "bg-linha-campo"}`} />
        {status === "off"
          ? "Não ligada. O dossiê abre só neste computador."
          : status === "locked"
            ? "O token guardado não abre mais neste computador. Cole de novo."
            : `Ligada, ${noAr(pages)}${counts ? "" : ". O token não deixa contar visitas"}`}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <button ref={refBotao} type="button" onClick={abrir} className={botao("linha")}>
          {ligada ? "Trocar token" : "Ligar Cloudflare"}
        </button>
        {ligada && (
          <Apagar
            rotulo="Remover"
            alvo="Cloudflare"
            aviso="O token sai deste computador. Os dossiês continuam aqui, sem endereço público."
            apagar={removeHostAction}
            aoApagar={() => refBotao.current?.focus()}
          />
        )}
      </div>
    </div>
  );
}
