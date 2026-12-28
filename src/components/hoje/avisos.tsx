"use client";

import Link from "next/link";
import { useState, useTransition, type ReactNode } from "react";
import { saveLocationAction } from "@/app/(app)/actions";
import type { Today } from "@/lib/opportunities/types";
import type { Radar } from "@/lib/radar";
import { botao } from "../botao";
import type { Trabalho } from "../radar";

const ENLACE = "inline-flex items-center font-semibold text-acao hover:text-acao-forte max-mesa:min-h-11";

function Aviso({ children, acao }: { children: ReactNode; acao: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-linha px-4 py-3">
      <p className="min-w-0 flex-1 basis-56 text-meta text-tinta-2">{children}</p>
      {acao}
    </div>
  );
}

/** Falta nota: quantas, por que parou, se parou, e o botão que retoma dali. */
export function FaltaNota({ total, radar, trabalho, temIA }: { total: number; radar: Radar; trabalho: Trabalho; temIA: boolean }) {
  if (total === 0 || trabalho.ocupado) return null;
  const parou = radar.outcome?.only === null ? radar.outcome.scoring?.stopped : null;
  return (
    <Aviso
      acao={
        temIA ? (
          <button type="button" onClick={() => trabalho.darNotas()} className={botao("linha")}>
            {total === 1 ? "Dar nota à pendente" : `Dar nota às ${total} pendentes`}
          </button>
        ) : (
          <Link href="/conexoes" className={botao("linha")}>
            Abrir Conexões
          </Link>
        )
      }
    >
      {!temIA ? (
        <>
          <strong className="font-semibold text-tinta">{total} sem nota.</strong> Falta uma chave de IA para comparar com os seus fatos.
        </>
      ) : parou ? (
        <>
          {parou.message}{" "}
          {parou.failure !== "stopped" && (
            <Link href={parou.failure === "cap" ? "/conexoes#teto" : "/conexoes"} className={ENLACE}>
              {parou.failure === "cap" ? "Mudar o teto" : "Ver Conexões"}
            </Link>
          )}
        </>
      ) : (
        "O MiraVagas retoma de onde parou. O que já tem nota não é pago de novo."
      )}
    </Aviso>
  );
}

/** O perfil não diz onde a pessoa mora. O currículo quase sempre diz, e aí basta confirmar. */
export function FaltaLocal({ perfilId, place }: { perfilId: string; place: Today["place"] }) {
  const [falhou, setFalhou] = useState(false);
  const [gravando, iniciar] = useTransition();
  if (place.known) return null;
  const { suggestion } = place;
  const perfil = `/perfis/${perfilId}`;

  function usar(local: string) {
    if (gravando) return;
    setFalhou(false);
    iniciar(async () => {
      try {
        await saveLocationAction(perfilId, local);
      } catch {
        setFalhou(true);
      }
    });
  }

  return (
    <Aviso
      acao={
        suggestion ? (
          <button type="button" aria-busy={gravando} onClick={() => usar(suggestion)} className={botao("linha", "max-w-full")}>
            <span className="truncate">Usar {suggestion}</span>
          </button>
        ) : (
          <Link href={perfil} className={botao("linha")}>
            Dizer em Perfis
          </Link>
        )
      }
    >
      Sem o seu local, aparecem vagas do país todo.{" "}
      {suggestion && (
        <Link href={perfil} className={ENLACE}>
          Moro em outro lugar
        </Link>
      )}
      <span role="alert" className="text-erro">
        {falhou && " O local não foi salvo. Tente de novo."}
      </span>
    </Aviso>
  );
}

/** Nota de um anúncio só, dentro da folha dele. */
export function DarNota({ id, radar, trabalho, temIA }: { id: string; radar: Radar; trabalho: Trabalho; temIA: boolean }) {
  if (!temIA) {
    return (
      <Link href="/conexoes" className={botao("linha")}>
        Ligar uma IA para dar nota
      </Link>
    );
  }
  const naVez = radar.activity?.only === id;
  const parou = radar.outcome?.only === id ? radar.outcome.scoring?.stopped : null;
  return (
    <>
      <button type="button" aria-disabled={trabalho.ocupado} onClick={() => trabalho.darNotas(id)} className={botao("linha", "aria-disabled:cursor-default aria-disabled:opacity-60")}>
        {naVez ? "Dando nota" : "Dar nota"}
      </button>
      <p role="status" className="text-meta text-tinta-2 empty:hidden">
        {parou ? parou.message : trabalho.ocupado && !naVez ? "O MiraVagas está ocupado com a rodada em curso." : null}
      </p>
    </>
  );
}
