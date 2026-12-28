"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { writeMaterialAction } from "@/app/(app)/material/actions";
import { verifyFactsAction } from "@/app/(app)/perfis/actions";
import { type Channel, type MaterialKind, type Workspace } from "@/lib/materials/types";
import { botao } from "../botao";
import { Seletor } from "../formulario";
import { CANAIS, nomeDaPeca } from "./rotulos";

const O_QUE_SAI: Record<MaterialKind, string> = {
  resume: "Um currículo só com o que está confirmado no seu perfil, nas palavras que este anúncio procura.",
  proposal: "Um texto curto, no idioma do anúncio, e 5 perguntas para levar à conversa.",
  dossier: "Uma página com o que você entendeu do pedido, o que já fez de parecido e como faria. Você manda o link.",
};

/** Antes do primeiro texto. Se falta algo, o que falta vira o próprio botão. */
export function Comecar({ mesa, kind, erro }: { mesa: Workspace; kind: MaterialKind; erro: string | null }) {
  const { opportunity, profile, facts, unverified, writer, channel, language } = mesa;
  const [canal, setCanal] = useState<Channel>(channel);
  const [falhou, setFalhou] = useState(false);
  const [pedindo, iniciar] = useTransition();
  const nome = nomeDaPeca(kind, opportunity.track).toLowerCase();
  const confirmar = facts.length === 0 && unverified.length > 0;

  function gerar() {
    if (pedindo) return;
    setFalhou(false);
    iniciar(async () => {
      try {
        if (confirmar) await verifyFactsAction(profile.id, unverified.map(({ id }) => id));
        await writeMaterialAction(opportunity.id, kind, kind === "proposal" ? canal : null);
      } catch {
        setFalhou(true);
      }
    });
  }

  return (
    <div className="grid max-w-160 gap-6">
      <p className="text-secao font-normal!">{O_QUE_SAI[kind]}</p>
      {!writer ? (
        <div className="grid justify-items-start gap-3">
          <p className="text-tinta-2">Falta uma IA para escrever.</p>
          <Link href="/conexoes" className={botao("acao")}>
            Ligar uma IA
          </Link>
        </div>
      ) : facts.length === 0 && !confirmar ? (
        <div className="grid justify-items-start gap-3">
          <p className="text-tinta-2">O perfil {profile.name} ainda não tem fatos, e o MiraVagas não inventa.</p>
          <Link href={`/perfis/${profile.id}`} className={botao("acao")}>
            Completar perfil
          </Link>
        </div>
      ) : (
        <>
          {confirmar && (
            <div>
              <h2 className="font-semibold">Estes fatos vieram do currículo. Estão certos?</h2>
              <ul className="relative mt-2 max-h-80 overflow-y-auto border-y border-linha">
                {unverified.map(({ id, label }) => (
                  <li key={id} className="border-b border-linha py-2 last:border-0 wrap-anywhere">
                    {label}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {kind === "proposal" && (
            <div className="max-w-64">
              <label htmlFor="canal" className="mb-1 block text-meta font-semibold text-tinta-2">
                Por onde vai
              </label>
              <Seletor id="canal" name="canal" opcoes={CANAIS} defaultValue={canal} onChange={(valor) => setCanal(valor as Channel)} />
            </div>
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <button type="button" aria-busy={pedindo} onClick={gerar} className={botao("acao", "max-mesa:h-12")}>
              {confirmar ? `Confirmar ${unverified.length} ${unverified.length === 1 ? "fato" : "fatos"} e gerar` : `Gerar ${nome}`}
            </button>
            {confirmar && (
              <Link href={`/perfis/${profile.id}`} className={botao("linha", "max-mesa:h-12")}>
                Corrigir no perfil
              </Link>
            )}
          </div>
          <p className="text-meta text-tinta-3">
            Escreve em {language === "en" ? "inglês" : "português"}, com {writer}.{!confirmar && unverified.length > 0 && ` ${unverified.length} ${unverified.length === 1 ? "fato por conferir fica" : "fatos por conferir ficam"} de fora.`}
          </p>
        </>
      )}
      <p role="alert" className="text-erro empty:hidden">
        {falhou ? "O MiraVagas não conseguiu começar. Tente de novo." : erro}
      </p>
    </div>
  );
}
