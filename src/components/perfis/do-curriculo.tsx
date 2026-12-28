"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { buildProfileAction } from "@/app/(app)/perfis/actions";
import type { ProfileRecord } from "@/lib/profiles/types";
import { botao } from "../botao";
import { ADICIONAR } from "./rotulos";

/**
 * Há currículo base e nenhum fato: o que falta para a IA separar os fatos. Sai
 * do banco, então continua certo depois de recarregar a página.
 */
export function DoCurriculo({ perfil, leitor, botaoCheio }: { perfil: ProfileRecord; leitor: string | null; botaoCheio: string }) {
  const router = useRouter();
  const [falhou, setFalhou] = useState(false);
  const [montando, iniciar] = useTransition();
  const { running, error } = perfil.reading;

  function montar() {
    if (montando) return;
    setFalhou(false);
    iniciar(async () => {
      try {
        // O aviso some quando os fatos chegam; o foco passa para o botão que fica.
        if (await buildProfileAction(perfil.id)) document.getElementById(ADICIONAR)?.focus();
      } catch {
        setFalhou(true);
      }
    });
  }

  const conexoes = (
    <Link href="/conexoes" className={leitor ? botao("linha") : botaoCheio}>
      Abrir Conexões
    </Link>
  );
  const [texto, acoes]: [string, ReactNode] = montando
    ? [`${leitor}, está separando os fatos. Pode levar um ou dois minutos.`, null]
    : !leitor
      ? ["O texto do currículo já está salvo. Falta uma chave de IA para separar os fatos dele.", conexoes]
      : running
        ? [
            "A IA ainda está lendo o currículo. Os fatos aparecem aqui quando ela terminar.",
            <button key="ver" type="button" onClick={() => router.refresh()} className={botao("linha")}>
              Ver se terminou
            </button>,
          ]
        : [
            error ?? `${leitor}, separa os fatos do currículo base. Telefone, e-mail e CPF não são enviados.`,
            <>
              <button type="button" onClick={montar} className={botaoCheio}>
                {error ? "Tentar de novo" : "Montar perfil com IA"}
              </button>
              {error && conexoes}
            </>,
          ];

  return (
    <div className="mt-4 grid justify-items-start gap-4 border-y border-linha py-6">
      <div role="status">
        <p className="font-semibold">
          {montando ? "Montando o perfil" : error && leitor && !running ? "Os fatos não foram separados" : "Currículo importado, fatos por separar"}
        </p>
        <p className="mt-1 max-w-[66ch] text-tinta-2">{texto}</p>
      </div>
      {acoes && <div className="flex flex-wrap gap-2">{acoes}</div>}
      <p role="alert" className="text-meta text-erro empty:hidden">
        {falhou && "A leitura não rodou. Tente de novo."}
      </p>
    </div>
  );
}
