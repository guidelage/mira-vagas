"use client";

import type { ReactNode } from "react";
import { saveAvoidAction, saveBlocklistAction, saveCapAction, saveStyleAction } from "@/app/(app)/conexoes/actions";
import type { Writing } from "@/lib/materials/style";
import { BotaoIcone, Campo, Formulario, useEdicao, type Resposta } from "../formulario";

/** Lê-se primeiro, corrige-se no mesmo lugar. */
function Editavel({
  editar,
  gravar,
  campos,
  children,
}: {
  editar: string;
  gravar: (dados: Record<string, unknown>) => Promise<Resposta>;
  campos: ReactNode;
  children: ReactNode;
}) {
  const { aberta, abrir, fechar, refBotao } = useEdicao();
  if (aberta) {
    return (
      <Formulario rotulo={editar} gravar={gravar} aoGravar={fechar} aoCancelar={fechar}>
        {campos}
      </Formulario>
    );
  }
  return (
    <div className="flex items-start gap-2">
      <div className="min-w-0 flex-1 pt-2">{children}</div>
      <BotaoIcone ref={refBotao} rotulo={editar} onClick={abrir} />
    </div>
  );
}

export function Teto({ valor, texto, gasto }: { valor: number; texto: string; gasto: string }) {
  return (
    <Editavel
      editar="Editar teto por dia"
      gravar={saveCapAction}
      campos={
        <Campo nome="cap" rotulo="Teto por dia, em dólares" ajuda="Só o valor, como 1 ou 2,50." className="max-w-64">
          {(atributos) => (
            <input
              {...atributos}
              inputMode="decimal"
              autoComplete="off"
              defaultValue={valor.toLocaleString("pt-BR", { useGrouping: false, minimumFractionDigits: Number.isInteger(valor) ? 0 : 2 })}
              className="campo"
            />
          )}
        </Campo>
      }
    >
      <p className="font-semibold">{texto}</p>
      <p className="text-meta text-tinta-2">{gasto} gastos hoje</p>
    </Editavel>
  );
}

/** Quantos termos aparecem antes de "e mais N". A lista toda está no lápis. */
const A_VISTA = 8;

export function Escrita({ escrita: { style, avoid } }: { escrita: Writing }) {
  return (
    <div className="grid gap-8">
      <Editavel
        editar="Editar tom"
        gravar={saveStyleAction}
        campos={
          <Campo nome="style" rotulo="Tom" ajuda="Regras curtas, como: direto, sem bajulação, frases curtas.">
            {(atributos) => <textarea {...atributos} rows={3} maxLength={600} defaultValue={style} className="campo max-h-60" />}
          </Campo>
        }
      >
        <p className="text-meta font-semibold text-tinta-2">Tom</p>
        <p className={style ? "" : "text-tinta-3"}>{style || "Nenhuma regra sua"}</p>
      </Editavel>
      <Editavel
        editar="Editar o que nunca escrever"
        gravar={saveAvoidAction}
        campos={
          <Campo nome="avoid" rotulo="Nunca escrever" ajuda="Uma palavra ou expressão por linha. Se a IA usar alguma, o MiraVagas manda reescrever uma vez.">
            {(atributos) => <textarea {...atributos} rows={8} defaultValue={avoid.join("\n")} className="campo max-h-80" />}
          </Campo>
        }
      >
        <p className="text-meta font-semibold text-tinta-2">Nunca escrever</p>
        <p className={avoid.length > 0 ? "wrap-anywhere" : "text-tinta-3"}>
          {avoid.length === 0
            ? "Nada proibido"
            : `${avoid.slice(0, A_VISTA).map((termo) => (termo === "—" ? "travessão (—)" : termo)).join(", ")}${avoid.length > A_VISTA ? ` e mais ${avoid.length - A_VISTA}` : ""}`}
        </p>
      </Editavel>
    </div>
  );
}

export function ListaNegra({ itens }: { itens: readonly string[] }) {
  return (
    <Editavel
      editar="Editar lista negra"
      gravar={saveBlocklistAction}
      campos={
        <Campo
          nome="blocklist"
          rotulo="Empresas e domínios"
          ajuda="Um por linha ou separados por vírgula. Pode colar o endereço de um anúncio: fica só o domínio."
        >
          {(atributos) => <textarea {...atributos} rows={5} defaultValue={itens.join("\n")} className="campo max-h-80" />}
        </Campo>
      }
    >
      {itens.length === 0 ? (
        <p className="text-tinta-3">Ninguém bloqueado</p>
      ) : (
        <ul className="grid gap-x-6 gap-y-1 @md:grid-cols-2">
          {itens.map((item) => (
            <li key={item} className="wrap-anywhere">
              {item}
            </li>
          ))}
        </ul>
      )}
    </Editavel>
  );
}
