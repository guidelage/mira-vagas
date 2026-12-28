"use client";

import { Plus } from "lucide-react";
import { importSkillsAction, removeSkillAction } from "@/app/(app)/conexoes/actions";
import type { ImportedView } from "@/lib/api/skills";
import { botao } from "../botao";
import { Apagar, Campo, Formulario, useEdicao } from "../formulario";

export function Skills({ skills }: { skills: readonly ImportedView[] }) {
  const { aberta, abrir, fechar, refBotao } = useEdicao();
  return (
    <div className="grid gap-4">
      {skills.length > 0 && (
        <ul>
          {skills.map(({ id, name, about, source }) => (
            <li key={id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-linha pb-3 not-first:border-t not-first:pt-3">
              <div className="min-w-0 flex-1 basis-64">
                <a href={source} target="_blank" rel="noreferrer" className="font-semibold text-acao underline underline-offset-2 wrap-anywhere">
                  {name}
                </a>
                {about && <p className="line-clamp-2 text-meta text-tinta-2">{about}</p>}
              </div>
              <Apagar rotulo="Remover" alvo={name} aviso="O agente deixa de ver este roteiro. O repositório continua como está." apagar={() => removeSkillAction(id)} aoApagar={() => refBotao.current?.focus()} />
            </li>
          ))}
        </ul>
      )}
      {aberta ? (
        <Formulario rotulo="Importar skills" gravar={importSkillsAction} aoGravar={fechar} aoCancelar={fechar} textoGravar="Importar" variante="linha">
          <Campo nome="address" rotulo="Repositório público" ajuda="Leia antes de importar: o seu agente vai seguir o que está escrito lá. Importar de novo atualiza.">
            {(atributos) => <input {...atributos} required type="text" inputMode="url" autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder="https://github.com/dono/repositorio" className="campo" />}
          </Campo>
        </Formulario>
      ) : (
        <div>
          <button ref={refBotao} type="button" onClick={abrir} className={botao("linha")}>
            <Plus size={16} />
            Importar do GitHub
          </button>
        </div>
      )}
    </div>
  );
}
