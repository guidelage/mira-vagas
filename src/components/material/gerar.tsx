"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { writeMaterialAction } from "@/app/(app)/material/actions";
import { mainKind, materialHref } from "@/lib/materials/types";
import type { Opportunity } from "@/lib/opportunities/types";
import { botao } from "../botao";

const CLASSE = botao("acao", "max-mesa:h-12 max-mesa:flex-1 max-mesa:px-3!");

/** O botão da decisão em Vagas e na Esteira. Um clique já começa a escrever e leva ao documento. */
export function GerarMaterial({ item: { id, track, materials } }: { item: Pick<Opportunity, "id" | "track" | "materials"> }) {
  const router = useRouter();
  const [falhou, setFalhou] = useState(false);
  const [pedindo, iniciar] = useTransition();
  const kind = mainKind(track);
  const nome = kind === "resume" ? "currículo" : "proposta";
  const endereco = materialHref(id, kind);
  if (materials.includes(kind)) {
    return (
      <Link href={endereco} className={CLASSE}>
        Revisar {nome}
      </Link>
    );
  }
  return (
    <button
      type="button"
      aria-busy={pedindo}
      onClick={() => {
        if (pedindo) return;
        setFalhou(false);
        iniciar(async () => {
          try {
            await writeMaterialAction(id, kind);
            router.push(endereco);
          } catch {
            setFalhou(true);
          }
        });
      }}
      className={CLASSE}
    >
      {falhou ? "Não começou. Tentar de novo" : pedindo ? "Começando" : `Gerar ${nome}`}
    </button>
  );
}
