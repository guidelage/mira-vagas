"use client";

import { saveHeaderAction } from "@/app/(app)/material/actions";
import type { Header } from "@/lib/materials/header";
import { BotaoIcone, Campo, Formulario, useEdicao } from "../formulario";

/** Nome e contato que abrem o currículo e o dossiê. Vêm do currículo importado e valem para o perfil todo. */
export function Cabeca({ perfilId, header: { name, contact }, travado }: { perfilId: string; header: Header; travado: boolean }) {
  const { aberta, abrir, fechar, refBotao } = useEdicao();
  if (aberta || (!name && !travado)) {
    return (
      <div className="mb-6 rounded-folha border border-linha p-4">
        <Formulario
          rotulo="Nome e contato"
          gravar={(dados) => saveHeaderAction(perfilId, dados)}
          aoGravar={fechar}
          aoCancelar={aberta ? fechar : undefined}
          variante="linha"
          focar={aberta}
          className="@xl:grid-cols-2"
        >
          <Campo nome="name" rotulo="Nome">
            {(atributos) => <input {...atributos} autoComplete="name" defaultValue={name} className="campo" />}
          </Campo>
          <Campo nome="contact" rotulo="Contato" ajuda="Separe com |, como: Niterói, RJ | (21) 90000-0000 | nome@exemplo.com">
            {(atributos) => <input {...atributos} autoComplete="off" defaultValue={contact} className="campo" />}
          </Campo>
        </Formulario>
      </div>
    );
  }
  return (
    <div className="mb-4 flex items-start gap-2">
      <div className="min-w-0 flex-1 px-2">
        <p className="text-nota wrap-anywhere">{name}</p>
        <p className="mt-1 text-tinta-2 wrap-anywhere">{contact || "Sem contato"}</p>
      </div>
      {!travado && <BotaoIcone ref={refBotao} rotulo="Editar nome e contato" onClick={abrir} />}
    </div>
  );
}
